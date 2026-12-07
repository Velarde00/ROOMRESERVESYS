const pool = require("../../db");
const { createNotification } = require("../services/notificationService");
const { handleErrorResponse } = require("../middleware/dbErrorMapper");

const ALLOWED_SEMESTER_NAMES = ["1ST SEMESTER", "2ND SEMESTER", "SUMMER"];

function requireAdmin(req, res) {
  if (!req.session?.user) {
    res.status(401).json({ error: "Authentication required." });
    return false;
  }

  if (!["ADMIN", "SUPER_ADMIN"].includes(req.session.user.role)) {
    res.status(403).json({ error: "Admin access required." });
    return false;
  }

  return true;
}

function isValidDate(value) {
  if (typeof value !== "string") return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (year < 1 || month < 1 || month > 12) return false;

  const date = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(date.getTime()) &&
    date.getUTCFullYear() === year &&
    date.getUTCMonth() + 1 === month &&
    date.getUTCDate() === day
  );
}

// GET /api/semesters
async function getSemesters(req, res) {
  try {
    const { current, active, include_archived } = req.query;

    let query = `
      SELECT
        s.semester_id,
        s.academic_year,
        s.semester_name,
        TO_CHAR(s.start_date, 'YYYY-MM-DD') AS start_date,
        TO_CHAR(s.end_date, 'YYYY-MM-DD') AS end_date,
        s.is_current,
        COALESCE(sa.is_archived, FALSE) AS is_archived,
        sa.archived_at,
        s.created_at,
        CASE
          WHEN COALESCE(sa.is_archived, FALSE) THEN 'ARCHIVED'
          WHEN CURRENT_DATE < s.start_date THEN 'UPCOMING'
          WHEN CURRENT_DATE >= s.start_date AND CURRENT_DATE < s.end_date THEN 'ACTIVE'
          ELSE 'PAST'
        END AS period_status,
        COALESCE(iv.total_verifications, 0)::int AS total_verifications,
        COALESCE(r.total_reservations, 0)::int AS total_reservations
      FROM public.semesters s
      LEFT JOIN public.semester_archives sa ON sa.semester_id = s.semester_id
      LEFT JOIN (
        SELECT semester_id, COUNT(*) AS total_verifications
        FROM public.institutional_verifications
        GROUP BY semester_id
      ) iv ON iv.semester_id = s.semester_id
      LEFT JOIN (
        SELECT s_inner.semester_id, COUNT(res.reservation_id) AS total_reservations
        FROM public.semesters s_inner
        JOIN public.reservations res 
          ON res.reservation_date >= s_inner.start_date 
         AND res.reservation_date < s_inner.end_date
        GROUP BY s_inner.semester_id
      ) r ON r.semester_id = s.semester_id
    `;

    const conditions = [];
    const params = [];

    if (current === "true") {
      params.push(true);
      conditions.push(`s.is_current = $${params.length}`);
    }

    if (active === "true") {
      conditions.push(`CURRENT_DATE >= s.start_date AND CURRENT_DATE < s.end_date`);
    }

    if (include_archived !== "true" && current !== "true") {
      // By default, list active or past non-archived semesters unless explicitly requested
    }

    if (conditions.length > 0) {
      query += ` WHERE ${conditions.join(" AND ")}`;
    }

    query += `
      ORDER BY s.is_current DESC, s.start_date DESC
    `;

    const result = await pool.query(query, params);

    if (current === "true") {
      if (result.rows.length === 0) {
        return res.status(404).json({ error: "No active semester is currently configured." });
      }
      return res.json(result.rows[0]);
    }

    return res.json({ semesters: result.rows });
  } catch (error) {
    return handleErrorResponse(error, res, "Failed to load semesters.");
  }
}

// GET /api/semesters/:id
async function getSemesterById(req, res) {
  const semesterId = Number(req.params.id);

  if (!Number.isInteger(semesterId) || semesterId < 1) {
    return res.status(400).json({ error: "Invalid semester ID." });
  }

  try {
    const result = await pool.query(
      `SELECT
         s.semester_id,
         s.academic_year,
         s.semester_name,
         TO_CHAR(s.start_date, 'YYYY-MM-DD') AS start_date,
         TO_CHAR(s.end_date, 'YYYY-MM-DD') AS end_date,
         s.is_current,
         COALESCE(sa.is_archived, FALSE) AS is_archived,
         sa.archived_at,
         s.created_at,
         CASE
           WHEN COALESCE(sa.is_archived, FALSE) THEN 'ARCHIVED'
           WHEN CURRENT_DATE < s.start_date THEN 'UPCOMING'
           WHEN CURRENT_DATE >= s.start_date AND CURRENT_DATE < s.end_date THEN 'ACTIVE'
           ELSE 'PAST'
         END AS period_status,
         COALESCE(iv.total_verifications, 0)::int AS total_verifications,
         COALESCE(r.total_reservations, 0)::int AS total_reservations
       FROM public.semesters s
       LEFT JOIN public.semester_archives sa ON sa.semester_id = s.semester_id
       LEFT JOIN (
         SELECT semester_id, COUNT(*) AS total_verifications
         FROM public.institutional_verifications
         WHERE semester_id = $1
         GROUP BY semester_id
       ) iv ON iv.semester_id = s.semester_id
       LEFT JOIN (
         SELECT s_inner.semester_id, COUNT(res.reservation_id) AS total_reservations
         FROM public.semesters s_inner
         JOIN public.reservations res 
           ON res.reservation_date >= s_inner.start_date 
          AND res.reservation_date < s_inner.end_date
         WHERE s_inner.semester_id = $1
         GROUP BY s_inner.semester_id
       ) r ON r.semester_id = s.semester_id
       WHERE s.semester_id = $1`,
      [semesterId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Semester not found." });
    }

    return res.json(result.rows[0]);
  } catch (error) {
    return handleErrorResponse(error, res, "Failed to load semester.");
  }
}

// POST /api/semesters
async function createSemester(req, res) {
  if (!requireAdmin(req, res)) return;

  const { academic_year, semester_name, start_date, end_date, is_current } = req.body || {};

  if (!academic_year || typeof academic_year !== "string" || !academic_year.trim()) {
    return res.status(400).json({ error: "Academic year is required (e.g. '2026-2027')." });
  }

  const normalizedYear = academic_year.trim();
  if (normalizedYear.length > 20) {
    return res.status(400).json({ error: "Academic year must not exceed 20 characters." });
  }

  if (!semester_name || typeof semester_name !== "string") {
    return res.status(400).json({
      error: `Semester name is required. Must be one of: ${ALLOWED_SEMESTER_NAMES.join(", ")}.`,
    });
  }

  const normalizedName = semester_name.trim().toUpperCase();
  if (!ALLOWED_SEMESTER_NAMES.includes(normalizedName)) {
    return res.status(400).json({
      error: `Invalid semester name. Allowed values: ${ALLOWED_SEMESTER_NAMES.join(", ")}.`,
    });
  }

  if (!isValidDate(start_date)) {
    return res.status(400).json({ error: "Invalid start date. Use YYYY-MM-DD format." });
  }

  if (!isValidDate(end_date)) {
    return res.status(400).json({ error: "Invalid end date. Use YYYY-MM-DD format." });
  }

  if (start_date >= end_date) {
    return res.status(400).json({ error: "End date must be later than start date." });
  }

  const makeCurrent = Boolean(is_current);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    if (makeCurrent) {
      await client.query(
        `UPDATE public.semesters
         SET is_current = FALSE
         WHERE is_current = TRUE`
      );
    }

    const result = await client.query(
      `INSERT INTO public.semesters
         (academic_year, semester_name, start_date, end_date, is_current)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING
         semester_id,
         academic_year,
         semester_name,
         TO_CHAR(start_date, 'YYYY-MM-DD') AS start_date,
         TO_CHAR(end_date, 'YYYY-MM-DD') AS end_date,
         is_current,
         created_at`,
      [normalizedYear, normalizedName, start_date, end_date, makeCurrent]
    );

    await client.query("COMMIT");

    return res.status(201).json({
      message: "Semester created successfully.",
      semester: result.rows[0],
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("Create semester error:", error);

    if (error.code === "23505") {
      return res.status(409).json({
        error: `A semester named '${normalizedName}' already exists for academic year '${normalizedYear}'.`,
      });
    }

    if (error.code === "23P01") {
      return res.status(409).json({
        error: "The specified semester date range overlaps with an existing semester.",
      });
    }

    if (error.code === "23514") {
      return res.status(400).json({
        error: error.message || "Invalid semester data violates database constraints.",
      });
    }

    return res.status(500).json({ error: "Failed to create semester." });
  } finally {
    client.release();
  }
}

// PATCH /api/semesters/:id
async function updateSemester(req, res) {
  if (!requireAdmin(req, res)) return;

  const semesterId = Number(req.params.id);

  if (!Number.isInteger(semesterId) || semesterId < 1) {
    return res.status(400).json({ error: "Invalid semester ID." });
  }

  const { academic_year, semester_name, start_date, end_date } = req.body || {};

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const existingRes = await client.query(
      `SELECT semester_id, academic_year, semester_name,
              TO_CHAR(start_date, 'YYYY-MM-DD') AS start_date,
              TO_CHAR(end_date, 'YYYY-MM-DD') AS end_date,
              is_current
       FROM public.semesters
       WHERE semester_id = $1
       FOR UPDATE`,
      [semesterId]
    );

    if (existingRes.rowCount === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Semester not found." });
    }

    const existing = existingRes.rows[0];

    const newYear = academic_year !== undefined
      ? String(academic_year).trim()
      : existing.academic_year;

    if (!newYear || newYear.length > 20) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Academic year must be between 1 and 20 characters." });
    }

    const newName = semester_name !== undefined
      ? String(semester_name).trim().toUpperCase()
      : existing.semester_name;

    if (!ALLOWED_SEMESTER_NAMES.includes(newName)) {
      await client.query("ROLLBACK");
      return res.status(400).json({
        error: `Invalid semester name. Allowed values: ${ALLOWED_SEMESTER_NAMES.join(", ")}.`,
      });
    }

    const newStart = start_date !== undefined ? start_date : existing.start_date;
    const newEnd = end_date !== undefined ? end_date : existing.end_date;

    if (!isValidDate(newStart) || !isValidDate(newEnd)) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Invalid date format. Use YYYY-MM-DD." });
    }

    if (newStart >= newEnd) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "End date must be later than start date." });
    }

    // Check if narrowing dates orphans approved reservations
    const orphanCheck = await client.query(
      `SELECT COUNT(*) AS count
       FROM public.reservations
       WHERE status = 'APPROVED'
         AND (
           (reservation_date >= $1::date AND reservation_date < $2::date)
         )
         AND NOT (
           reservation_date >= $3::date AND reservation_date < $4::date
         )`,
      [existing.start_date, existing.end_date, newStart, newEnd]
    );

    if (Number(orphanCheck.rows[0].count) > 0) {
      await client.query("ROLLBACK");
      return res.status(409).json({
        error: `Cannot update semester date bounds because ${orphanCheck.rows[0].count} approved reservation(s) would fall outside the new dates.`,
      });
    }

    const updateRes = await client.query(
      `UPDATE public.semesters
       SET academic_year = $1,
           semester_name = $2,
           start_date = $3,
           end_date = $4
       WHERE semester_id = $5
       RETURNING
         semester_id,
         academic_year,
         semester_name,
         TO_CHAR(start_date, 'YYYY-MM-DD') AS start_date,
         TO_CHAR(end_date, 'YYYY-MM-DD') AS end_date,
         is_current,
         created_at`,
      [newYear, newName, newStart, newEnd, semesterId]
    );

    await client.query("COMMIT");

    return res.json({
      message: "Semester updated successfully.",
      semester: updateRes.rows[0],
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("Update semester error:", error);

    if (error.code === "23505") {
      return res.status(409).json({
        error: "A semester with this name already exists for this academic year.",
      });
    }

    if (error.code === "23P01") {
      return res.status(409).json({
        error: "The specified semester date range overlaps with an existing semester.",
      });
    }

    return res.status(500).json({ error: "Failed to update semester." });
  } finally {
    client.release();
  }
}

// POST /api/semesters/:id/set-current
async function setCurrentSemester(req, res) {
  if (!requireAdmin(req, res)) return;

  const semesterId = Number(req.params.id);

  if (!Number.isInteger(semesterId) || semesterId < 1) {
    return res.status(400).json({ error: "Invalid semester ID." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const targetRes = await client.query(
      `SELECT s.semester_id, s.academic_year, s.semester_name,
              TO_CHAR(s.start_date, 'YYYY-MM-DD') AS start_date,
              TO_CHAR(s.end_date, 'YYYY-MM-DD') AS end_date,
              s.is_current,
              COALESCE(sa.is_archived, FALSE) AS is_archived
       FROM public.semesters s
       LEFT JOIN public.semester_archives sa ON sa.semester_id = s.semester_id
       WHERE s.semester_id = $1
       FOR UPDATE OF s`,
      [semesterId]
    );

    if (targetRes.rowCount === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Semester not found." });
    }

    const target = targetRes.rows[0];

    if (target.is_archived) {
      await client.query("ROLLBACK");
      return res.status(400).json({
        error: "Cannot activate an archived semester. Unarchive or create a new semester.",
      });
    }

    const nowYMD = new Date().toISOString().slice(0, 10);
    if (target.end_date < nowYMD) {
      await client.query("ROLLBACK");
      return res.status(400).json({
        error: "Cannot activate a semester whose end date has already passed.",
      });
    }

    if (target.is_current) {
      await client.query("ROLLBACK");
      return res.status(200).json({
        message: "This semester is already the active current semester.",
        semester: target,
      });
    }

    // Get previous current semester for audit trail
    const prevCurrentRes = await client.query(
      `SELECT semester_id, academic_year, semester_name
       FROM public.semesters
       WHERE is_current = TRUE`
    );
    const previousSemester = prevCurrentRes.rows[0] || null;

    // Set all existing current semesters to FALSE
    await client.query(
      `UPDATE public.semesters
       SET is_current = FALSE
       WHERE is_current = TRUE`
    );

    // Set target semester to TRUE
    const updateRes = await client.query(
      `UPDATE public.semesters
       SET is_current = TRUE
       WHERE semester_id = $1
       RETURNING
         semester_id,
         academic_year,
         semester_name,
         TO_CHAR(start_date, 'YYYY-MM-DD') AS start_date,
         TO_CHAR(end_date, 'YYYY-MM-DD') AS end_date,
         is_current,
         created_at`,
      [semesterId]
    );

    // Record in admin audit log
    await client.query(
      `INSERT INTO public.admin_audit_logs (user_id, action_type, entity_type, entity_id, details, ip_address)
       VALUES ($1, 'SEMESTER_SET_CURRENT', 'SEMESTER', $2, $3, $4)`,
      [
        req.session?.user?.userId || null,
        String(semesterId),
        JSON.stringify({
          previousSemester,
          newSemester: updateRes.rows[0],
        }),
        req.ip || null,
      ]
    );

    // Notify all administrators about the active semester change
    const admins = await client.query(
      `SELECT u.user_id
       FROM public.users u
       JOIN public.roles r ON r.role_id = u.role_id
       WHERE r.role_name = 'ADMIN'`
    );

    for (const admin of admins.rows) {
      await createNotification(client, {
        userId: admin.user_id,
        title: "Current semester updated",
        message: `Academic semester switched to ${target.academic_year} ${target.semester_name}.`,
        link: "/admin/semesters",
      });
    }

    await client.query("COMMIT");

    return res.status(200).json({
      message: `Successfully set ${target.academic_year} ${target.semester_name} as the current semester.`,
      semester: {
        ...updateRes.rows[0],
        is_archived: false,
      },
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    return handleErrorResponse(error, res, "Failed to switch current semester.");
  } finally {
    client.release();
  }
}

// POST /api/semesters/:id/archive
async function archiveSemester(req, res) {
  if (!requireAdmin(req, res)) return;

  const semesterId = Number(req.params.id);

  if (!Number.isInteger(semesterId) || semesterId < 1) {
    return res.status(400).json({ error: "Invalid semester ID." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const checkRes = await client.query(
      `SELECT semester_id, academic_year, semester_name, is_current,
              TO_CHAR(start_date, 'YYYY-MM-DD') AS start_date,
              TO_CHAR(end_date, 'YYYY-MM-DD') AS end_date
       FROM public.semesters
       WHERE semester_id = $1
       FOR UPDATE`,
      [semesterId]
    );

    if (checkRes.rowCount === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Semester not found." });
    }

    const semester = checkRes.rows[0];

    if (semester.is_current) {
      await client.query("ROLLBACK");
      return res.status(400).json({
        error: "Cannot archive the active current semester. Please set another semester as current before archiving.",
      });
    }

    // Persist archive state in semester_archives table
    const archiveRes = await client.query(
      `INSERT INTO public.semester_archives (semester_id, is_archived, archived_at, archived_by)
       VALUES ($1, TRUE, CURRENT_TIMESTAMP, $2)
       ON CONFLICT (semester_id) DO UPDATE
       SET is_archived = TRUE, archived_at = CURRENT_TIMESTAMP, archived_by = $2
       RETURNING is_archived, archived_at`,
      [semesterId, req.session?.user?.userId || null]
    );

    // Also attempt updating the column in semesters if present (protected by SAVEPOINT)
    await client.query("SAVEPOINT sp_sem_archive_col");
    try {
      await client.query(
        `UPDATE public.semesters SET is_archived = TRUE, archived_at = CURRENT_TIMESTAMP WHERE semester_id = $1`,
        [semesterId]
      );
      await client.query("RELEASE SAVEPOINT sp_sem_archive_col");
    } catch {
      await client.query("ROLLBACK TO SAVEPOINT sp_sem_archive_col");
    }

    // Record in admin audit log
    await client.query(
      `INSERT INTO public.admin_audit_logs (user_id, action_type, entity_type, entity_id, details, ip_address)
       VALUES ($1, 'SEMESTER_ARCHIVE', 'SEMESTER', $2, $3, $4)`,
      [
        req.session?.user?.userId || null,
        String(semesterId),
        JSON.stringify({
          semester_id: semesterId,
          academic_year: semester.academic_year,
          semester_name: semester.semester_name,
        }),
        req.ip || null,
      ]
    );

    await client.query("COMMIT");

    return res.status(200).json({
      message: `Semester ${semester.academic_year} ${semester.semester_name} marked as archived/past.`,
      semester: {
        ...semester,
        is_archived: true,
        archived_at: archiveRes.rows[0].archived_at,
        period_status: "ARCHIVED",
      },
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    return handleErrorResponse(error, res, "Failed to archive semester.");
  } finally {
    client.release();
  }
}

module.exports = {
  getSemesters,
  getSemesterById,
  createSemester,
  updateSemester,
  setCurrentSemester,
  archiveSemester,
};
