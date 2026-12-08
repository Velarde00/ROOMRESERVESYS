const pool = require("../../db");
const { handleErrorResponse } = require("../middleware/dbErrorMapper");

const RESERVATION_STATUSES = new Set([
  "PENDING",
  "APPROVED",
  "CHECKED_IN",
  "CHECKED_OUT",
  "NO_SHOW",
  "DONE",
  "CANCELLED",
  "REJECTED",
]);

const WINDOWS = {
  "24h": { bucketCount: 24, stepHours: 1 },
  "7d": { bucketCount: 7, stepHours: 24 },
  "30d": { bucketCount: 30, stepHours: 24 },
};

const USER_PAGE_SIZE = 20;
const MAX_USER_PAGE = 500;

function parsePositiveInteger(value) {
  if (value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}

async function getReservationAnalytics(req, res) {
  const windowKey = req.query.window || "7d";
  const windowConfig = WINDOWS[windowKey];
  if (!windowConfig) {
    return res.status(400).json({ message: "Window must be 24h, 7d, or 30d." });
  }

  const collegeId = parsePositiveInteger(req.query.college_id);
  const programId = parsePositiveInteger(req.query.program_id);
  if (collegeId === undefined || programId === undefined) {
    return res.status(400).json({ message: "College and program filters must be positive integers." });
  }

  const status = String(req.query.status || "ALL").toUpperCase();
  if (status !== "ALL" && !RESERVATION_STATUSES.has(status)) {
    return res.status(400).json({ message: "Invalid reservation status filter." });
  }

  const venueScope = req.query.venue_scope || "all";
  if (!["all", "college", "shared"].includes(venueScope)) {
    return res.status(400).json({ message: "Venue scope must be all, college, or shared." });
  }

  const page = parsePositiveInteger(req.query.page || "1");
  if (page === undefined || page > MAX_USER_PAGE) {
    return res.status(400).json({ message: `Page must be between 1 and ${MAX_USER_PAGE}.` });
  }

  const pageSize = parsePositiveInteger(req.query.pageSize || String(USER_PAGE_SIZE));
  if (pageSize === undefined || pageSize > 100) {
    return res.status(400).json({ message: "Page size must be between 1 and 100." });
  }

  try {
    const [trend, colleges, programs, users, venues] = await Promise.all([
      pool.query(
        `
          WITH settings AS (
            SELECT
              CURRENT_TIMESTAMP AS as_of,
              $1::int AS bucket_count,
              $2::int AS step_hours
          ),
          buckets AS (
            SELECT
              s.as_of,
              s.bucket_count,
              s.step_hours,
              slot.idx,
              s.as_of
                - make_interval(hours => s.bucket_count * s.step_hours)
                + make_interval(hours => slot.idx * s.step_hours) AS bucket_start
            FROM settings s
            CROSS JOIN LATERAL generate_series(0, s.bucket_count - 1) AS slot(idx)
          )
          SELECT
            b.bucket_start,
            COUNT(r.reservation_id) FILTER (
              WHERE r.created_at >= b.bucket_start
                AND r.created_at < b.bucket_start + make_interval(hours => b.step_hours)
            )::int AS current_count,
            COUNT(r.reservation_id) FILTER (
              WHERE r.created_at >= b.bucket_start - make_interval(hours => b.bucket_count * b.step_hours)
                AND r.created_at < b.bucket_start - make_interval(hours => b.bucket_count * b.step_hours)
                  + make_interval(hours => b.step_hours)
            )::int AS previous_count
          FROM buckets b
          LEFT JOIN public.reservations r
            ON r.created_at >= b.bucket_start - make_interval(hours => b.bucket_count * b.step_hours)
           AND r.created_at < b.bucket_start + make_interval(hours => b.step_hours)
          GROUP BY b.bucket_start, b.bucket_count, b.step_hours, b.idx
          ORDER BY b.idx
        `,
        [windowConfig.bucketCount, windowConfig.stepHours]
      ),
      pool.query(`
        SELECT
          c.college_id,
          c.college_name,
          COUNT(r.reservation_id)::int AS total_reservations
        FROM public.colleges c
        LEFT JOIN public.user_colleges uc
          ON uc.college_id = c.college_id
         AND COALESCE(uc.is_deleted, FALSE) = FALSE
        LEFT JOIN public.users u ON u.user_id = uc.user_id
        LEFT JOIN public.reservations r ON r.user_id = u.user_id
        GROUP BY c.college_id, c.college_name

        UNION ALL

        SELECT
          NULL::int AS college_id,
          'Unassigned' AS college_name,
          COUNT(r.reservation_id)::int AS total_reservations
        FROM public.reservations r
        JOIN public.users u ON u.user_id = r.user_id
        LEFT JOIN public.user_colleges uc
          ON uc.user_id = u.user_id
         AND COALESCE(uc.is_deleted, FALSE) = FALSE
        WHERE uc.user_id IS NULL
        HAVING COUNT(r.reservation_id) > 0

        ORDER BY total_reservations DESC, college_name ASC
      `),
      pool.query(`
        SELECT department_id AS program_id, college_id, department_name, program_code
        FROM public.departments
        ORDER BY department_name ASC
      `),
      pool.query(
        `
          WITH effective_reservations AS (
            SELECT
              r.user_id,
              CASE
                WHEN r.status IN ('CANCELLED', 'REJECTED') THEN r.status
                ELSE COALESCE(rl.reservation_status, r.status)
              END AS effective_status
            FROM public.reservations r
            LEFT JOIN public.reservation_lifecycle rl ON rl.reservation_id = r.reservation_id
          ),
          ranked_users AS (
            SELECT
              u.user_id,
              u.school_id,
              CONCAT_WS(' ', u.first_name, u.middle_name, u.last_name) AS name,
              uc.college_id,
              c.college_name,
              uc.department_id AS program_id,
              d.department_name AS program_name,
              COUNT(*)::int AS total_reservations
            FROM effective_reservations r
            JOIN public.users u ON u.user_id = r.user_id
            LEFT JOIN public.user_colleges uc
              ON uc.user_id = u.user_id
             AND COALESCE(uc.is_deleted, FALSE) = FALSE
            LEFT JOIN public.colleges c ON c.college_id = uc.college_id
            LEFT JOIN public.departments d ON d.department_id = uc.department_id
            WHERE ($1::int IS NULL OR uc.college_id = $1)
              AND ($2::int IS NULL OR uc.department_id = $2)
              AND ($3::text IS NULL OR r.effective_status = $3)
            GROUP BY
              u.user_id,
              u.school_id,
              u.first_name,
              u.middle_name,
              u.last_name,
              uc.college_id,
              c.college_name,
              uc.department_id,
              d.department_name
          )
          SELECT
            ranked_users.*,
            COUNT(*) OVER()::int AS total_users
          FROM ranked_users
          ORDER BY total_reservations DESC, user_id ASC
          LIMIT $4
          OFFSET $5
        `,
        [collegeId, programId, status === "ALL" ? null : status, pageSize, (page - 1) * pageSize]
      ),
      pool.query(
        `
          SELECT
            rm.room_id,
            rm.room_name,
            rm.location,
            rd.college_id,
            c.college_name,
            (COALESCE(rd.is_shared, FALSE) OR rd.college_id IS NULL) AS is_shared,
            COUNT(r.reservation_id)::int AS total_reservations
          FROM public.rooms rm
          LEFT JOIN public.room_details rd ON rd.room_id = rm.room_id
          LEFT JOIN public.colleges c ON c.college_id = rd.college_id
          JOIN public.reservations r ON r.room_id = rm.room_id
          WHERE $1::text = 'all'
             OR ($1::text = 'college' AND NOT COALESCE(rd.is_shared, FALSE) AND rd.college_id IS NOT NULL)
             OR ($1::text = 'shared' AND (COALESCE(rd.is_shared, FALSE) OR rd.college_id IS NULL))
          GROUP BY rm.room_id, rm.room_name, rm.location, rd.college_id, rd.is_shared, c.college_name
          ORDER BY total_reservations DESC, rm.room_name ASC
          LIMIT 10
        `,
        [venueScope]
      ),
    ]);

    return res.json({
      trend: {
        window: windowKey,
        buckets: trend.rows,
      },
      colleges: colleges.rows,
      programs: programs.rows,
      users: {
        rows: users.rows,
        total: users.rows[0]?.total_users || 0,
        page,
        pageSize,
      },
      venues: {
        scope: venueScope,
        rows: venues.rows,
      },
    });
  } catch (error) {
    return handleErrorResponse(error, res, "Failed to load reservation analytics.");
  }
}

module.exports = { getReservationAnalytics };
