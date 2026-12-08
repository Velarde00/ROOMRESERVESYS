const pool = require("../../db");
const { createNotification } = require("../services/notificationService");
const { syncCompletedReservations } = require("../services/reservationLifecycleService");
const { handleErrorResponse } = require("../middleware/dbErrorMapper");

const CAMPUS_OPEN_TIME = process.env.CAMPUS_OPEN_TIME || "07:00";
const CAMPUS_CLOSE_TIME = process.env.CAMPUS_CLOSE_TIME || "22:00";
const MIN_RESERVATION_DURATION_MINS = parseInt(process.env.MIN_RESERVATION_DURATION_MINS, 10) || 30;
const MAX_RESERVATION_DURATION_MINS = parseInt(process.env.MAX_RESERVATION_DURATION_MINS, 10) || 480;

function calculateMinutesBetweenTimes(startTime, endTime) {
  const [sh, sm] = startTime.split(":").map(Number);
  const [eh, em] = endTime.split(":").map(Number);
  return (eh * 60 + em) - (sh * 60 + sm);
}

async function notifyAdmins(client, notification) {
  const admins = await client.query(
    `SELECT u.user_id
     FROM public.users u
     JOIN public.roles r ON r.role_id = u.role_id
     WHERE r.role_name = 'ADMIN'`,
  );

  for (const admin of admins.rows) {
    await createNotification(client, { ...notification, userId: admin.user_id });
  }
}

const isValidReservationDate = (value) => {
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
};

const isValidReservationTime = (value) => {
  if (typeof value !== "string") return false;

  return /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/.test(value);
};

const createReservation = async (req, res) => {
  const user = req.session?.user;

  // A reservation request must come from a logged-in account.
  if (!user) {
    return res.status(401).json({
      error: "Authentication required",
    });
  }

  // Admin / Super Admin reservation creation is pending the team's policy decision.
  if (["ADMIN", "SUPER_ADMIN"].includes(user.role)) {
    return res.status(403).json({
      error: "Admin reservation creation is not currently allowed",
    });
  }

  // Only student and approved faculty accounts may submit requests.
  if (!["STUDENT", "FACULTY"].includes(user.role)) {
    return res.status(403).json({
      error: "You are not allowed to create reservations",
    });
  }

  // Institutional verification onboarding check
  if (user.role === "STUDENT" && user.isVerified === false) {
    return res.status(403).json({
      error: "Institutional verification is pending. Please upload your Certificate of Registration (COR) before reserving rooms.",
    });
  }

  try {
    const body = req.body;

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return res.status(400).json({
        error: "A valid JSON request body is required",
      });
    }

    const {
  room_id,
  reservation_date,
  start_time,
  end_time,
  purpose,
  attendee_count,
} = body;

    if (
      room_id === undefined ||
      room_id === null ||
      room_id === "" ||
      reservation_date === undefined ||
      start_time === undefined ||
      end_time === undefined ||
      purpose === undefined
    ) {
      return res.status(400).json({
        error: "All reservation fields are required",
      });
    }

    const roomId =
      typeof room_id === "number"
        ? room_id
        : typeof room_id === "string" && /^[1-9]\d*$/.test(room_id)
          ? Number(room_id)
          : NaN;

    if (!Number.isSafeInteger(roomId) || roomId <= 0) {
      return res.status(400).json({
        error: "Invalid room ID",
      });
    }

    if (!isValidReservationDate(reservation_date)) {
      return res.status(400).json({
        error: "Invalid reservation date",
      });
    }

    if (
      !isValidReservationTime(start_time) ||
      !isValidReservationTime(end_time)
    ) {
      return res.status(400).json({
        error: "Invalid time. Use HH:MM or HH:MM:SS",
      });
    }

    if (typeof purpose !== "string" || !purpose.trim()) {
      return res.status(400).json({
        error: "Purpose must not be empty",
      });
    }

    if (
  !Number.isSafeInteger(attendee_count) ||
  attendee_count <= 0
) {
  return res.status(400).json({
    error: "Attendee count must be a positive whole number",
  });
}

    // The owner comes from the authenticated session, never req.body.
    const userId = Number(user.userId);

    const userResult = await pool.query(
      "SELECT user_id FROM users WHERE user_id = $1",
      [userId],
    );

    if (userResult.rows.length === 0) {
      return res.status(401).json({
        error: "User account no longer exists",
      });
    }

    const roomResult = await pool.query(
      `SELECT r.room_id, r.room_type, r.status, r.capacity, rd.college_id, rd.is_deleted,
              COALESCE(rd.is_shared, rd.college_id IS NULL) AS is_shared
       FROM public.rooms r
       LEFT JOIN public.room_details rd ON rd.room_id = r.room_id
       WHERE r.room_id = $1`,
      [roomId],
    );

    if (roomResult.rows.length === 0 || roomResult.rows[0].is_deleted === true) {
      return res.status(404).json({
        error: "Room not found",
      });
    }

    if (roomResult.rows[0].status !== "ACTIVE") {
      return res.status(400).json({
        error: "Room is not available for reservation",
      });
    }

    // College scoping: Specialized non-shared college rooms may only be reserved by students of that college.
    // Shared venues (including college-hosted shared venues like CLA general classrooms) are open to all colleges.
    const roomCollegeId = roomResult.rows[0].college_id;
    const isSharedVenue = Boolean(roomResult.rows[0].is_shared);
    if (
      !isSharedVenue &&
      user.role === "STUDENT" &&
      user.collegeId &&
      roomCollegeId !== null &&
      roomCollegeId !== undefined &&
      roomCollegeId !== user.collegeId
    ) {
      return res.status(403).json({
        error: "This room is reserved for members of another college. You may reserve rooms in your assigned college or shared campus venues.",
      });
    }

    if (attendee_count > roomResult.rows[0].capacity) {
  return res.status(400).json({
    error: `Attendee count exceeds room capacity of ${roomResult.rows[0].capacity}`,
  });
}

const semesterResult = await pool.query(
  `SELECT 1
   FROM public.semesters s
   LEFT JOIN public.semester_archives sa ON sa.semester_id = s.semester_id
   WHERE s.is_current = TRUE
     AND COALESCE(sa.is_archived, FALSE) = FALSE
     AND $1::date >= s.start_date
     AND $1::date < s.end_date`,
  [reservation_date],
);

if (!semesterResult.rowCount) {
  return res.status(400).json({
    error: "Reservation date must be within the active, non-archived current semester",
  });
}

    const timeResult = await pool.query("SELECT $1::time < $2::time AS valid", [
      start_time,
      end_time,
    ]);

    if (!timeResult.rows[0].valid) {
      return res.status(400).json({
        error: "End time must be later than start time",
      });
    }

    // Operating hours check
    if (start_time < CAMPUS_OPEN_TIME || end_time > CAMPUS_CLOSE_TIME) {
      return res.status(400).json({
        error: `Reservations must be within campus operating hours (${CAMPUS_OPEN_TIME} to ${CAMPUS_CLOSE_TIME})`,
      });
    }

    // Reservation duration bounds check
    const durationMinutes = calculateMinutesBetweenTimes(start_time, end_time);
    if (durationMinutes < MIN_RESERVATION_DURATION_MINS) {
      return res.status(400).json({
        error: `Reservation duration must be at least ${MIN_RESERVATION_DURATION_MINS} minutes.`,
      });
    }

    if (durationMinutes > MAX_RESERVATION_DURATION_MINS) {
      return res.status(400).json({
        error: `Reservation duration cannot exceed ${MAX_RESERVATION_DURATION_MINS} minutes (${Math.floor(MAX_RESERVATION_DURATION_MINS / 60)} hours).`,
      });
    }

    // Check for room blackout or maintenance schedules (exact continuous timestamp range)
    const blackoutResult = await pool.query(
      `SELECT reason
       FROM public.room_blackouts
       WHERE room_id = $1
         AND tsrange(start_date + start_time, end_date + end_time) &&
             tsrange($2::date + $3::time, $2::date + $4::time)
       LIMIT 1`,
      [roomId, reservation_date, start_time, end_time],
    );

    if (blackoutResult.rows.length > 0) {
      return res.status(409).json({
        error: `Room is unavailable during this time due to scheduled blackout: ${blackoutResult.rows[0].reason}`,
      });
    }

    // Only approved reservations block a requested time slot.
    const conflictResult = await pool.query(
      `SELECT reservation_id
       FROM reservations
       WHERE room_id = $1
         AND reservation_date = $2
         AND status = 'APPROVED'
         AND start_time < $4
         AND end_time > $3`,
      [roomId, reservation_date, start_time, end_time],
    );

    if (conflictResult.rows.length > 0) {
      return res.status(409).json({
        error: "Room is already reserved during this time",
      });
    }

    const result = await pool.query(
      `INSERT INTO reservations
        (user_id, room_id, reservation_date, start_time, end_time, purpose, attendee_count)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING
         reservation_id,
         user_id,
         room_id,
         attendee_count,
         TO_CHAR(reservation_date, 'YYYY-MM-DD') AS reservation_date,
         start_time,
         end_time,
         purpose,
         status,
         created_at,
         updated_at,
         approved_by,
         approved_at,
         rejected_by,
         rejected_at,
         cancelled_by,
         cancelled_at,
         cancellation_reason`,
      [userId, roomId, reservation_date, start_time, end_time, purpose.trim(), attendee_count,],
    );

    const createdReservation = result.rows[0];

    const admins = await pool.query(
      `SELECT u.user_id
       FROM public.users u
       JOIN public.roles r ON r.role_id = u.role_id
       WHERE r.role_name = 'ADMIN'`,
    );
    for (const admin of admins.rows) {
      await createNotification(pool, {
        userId: admin.user_id,
        title: "New reservation request",
        message: `A new reservation request was submitted by ${user.firstName || "a user"}.`,
        link: "/manage-reservations",
      });
    }

    return res.status(201).json(result.rows[0]);
  } catch (error) {
    return handleErrorResponse(error, res, "Failed to create reservation");
  }
};

const getReservations = async (req, res) => {
  const user = req.session?.user;

  if (!user) {
    return res.status(401).json({
      error: "Authentication required",
    });
  }

  try {
    await syncCompletedReservations(pool);
   let query = `
  SELECT
    r.reservation_id,
    r.user_id,
    r.room_id,
    u.first_name,
    u.last_name,
    u.school_id,
    rm.room_name,
    rm.room_type,
    rm.location,
    r.attendee_count,
    TO_CHAR(r.reservation_date, 'YYYY-MM-DD') AS reservation_date,
    r.start_time,
    r.end_time,
    r.purpose,
    CASE WHEN r.status IN ('CANCELLED', 'REJECTED') THEN r.status ELSE COALESCE(rl.reservation_status, r.status) END AS status,
    rl.reservation_status,
    rl.actual_checkin_time,
    rl.actual_checkout_time,
    rl.qr_token,
    rl.checkin_grace_minutes,
    rl.no_show_recorded_at,
    COALESCE(rk.status, 'AVAILABLE') AS key_status,
    rk.key_code,
    rk.is_late_return,
    rk.late_minutes,
    COALESCE(rd.occupancy_status, CASE WHEN rm.status = 'ACTIVE' THEN 'AVAILABLE' ELSE rm.status END) AS room_status,
    r.created_at,
    r.updated_at,
    r.approved_by,
    r.approved_at,
    r.rejected_by,
    r.rejected_at,
    r.cancelled_by,
    r.cancelled_at,
    r.cancellation_reason,
    r.rejection_reason,
    rd.college_id,
    c.college_name,
    c.college_code
  FROM reservations r
  JOIN users u ON u.user_id = r.user_id
  JOIN rooms rm ON rm.room_id = r.room_id
  LEFT JOIN room_details rd ON rd.room_id = rm.room_id
  LEFT JOIN colleges c ON c.college_id = rd.college_id
  LEFT JOIN reservation_lifecycle rl ON rl.reservation_id = r.reservation_id
  LEFT JOIN room_keys rk ON rk.room_id = rm.room_id
`;
    const params = [];

    // Scoping:
    // - College Admin sees reservations for rooms assigned to their college (including college-hosted shared venues),
    //   NOT General university-wide venues (college_id IS NULL, which are managed by Super Admin).
    // - Super Admin sees all reservations, or General venues only (?general_only=true), or by ?college_id.
    // - Students and faculty see only their own reservations.
    if (user.role === "ADMIN") {
      let adminCollegeId = user.collegeId;
      if (adminCollegeId === undefined) {
        const caRes = await pool.query(`SELECT college_id FROM public.college_admins WHERE user_id = $1`, [user.userId]);
        adminCollegeId = caRes.rows[0]?.college_id || null;
        user.collegeId = adminCollegeId;
      }
      if (adminCollegeId) {
        query += " WHERE rd.college_id = $1";
        params.push(adminCollegeId);
      } else {
        return res.json([]);
      }
    } else if (user.role === "SUPER_ADMIN") {
      if (req.query.general_only === "true") {
        query += " WHERE rd.college_id IS NULL";
      } else if (req.query.college_id) {
        const parsed = Number(req.query.college_id);
        if (Number.isInteger(parsed) && parsed > 0) {
          query += " WHERE rd.college_id = $1";
          params.push(parsed);
        }
      }
    } else {
      query += " WHERE r.user_id = $1";
      params.push(user.userId);
    }

query += " ORDER BY r.reservation_date, r.start_time";

    const result = await pool.query(query, params);

    return res.json(result.rows);
  } catch (error) {
    console.error("Error fetching reservations:", error);

    return res.status(500).json({
      error: "Failed to fetch reservations",
    });
  }
};

const getReservationById = async (req, res) => {
  const user = req.session?.user;

  if (!user) {
    return res.status(401).json({
      error: "Authentication required",
    });
  }

  const { id } = req.params;

  if (!/^[1-9]\d*$/.test(id)) {
    return res.status(400).json({
      error: "Invalid reservation ID",
    });
  }

  try {
    await syncCompletedReservations(pool);
    let query = `
      SELECT
        r.reservation_id,
        r.user_id,
        r.room_id,
        rm.room_name,
        rm.room_type,
        rm.location,
        u.school_id,
        r.attendee_count,
        TO_CHAR(r.reservation_date, 'YYYY-MM-DD') AS reservation_date,
        r.start_time,
        r.end_time,
        r.purpose,
        CASE WHEN r.status IN ('CANCELLED', 'REJECTED') THEN r.status ELSE COALESCE(rl.reservation_status, r.status) END AS status,
        rl.reservation_status,
        rl.actual_checkin_time,
        rl.actual_checkout_time,
        rl.qr_token,
        rl.checkin_grace_minutes,
        rl.no_show_recorded_at,
        COALESCE(rk.status, 'AVAILABLE') AS key_status,
        rk.key_code,
        rk.is_late_return,
        rk.late_minutes,
        COALESCE(rd.occupancy_status, CASE WHEN rm.status = 'ACTIVE' THEN 'AVAILABLE' ELSE rm.status END) AS room_status,
        r.created_at,
        r.updated_at,
        r.approved_by,
        r.approved_at,
        r.rejected_by,
        r.rejected_at,
        r.cancelled_by,
        r.cancelled_at,
        r.cancellation_reason,
        r.rejection_reason
      FROM reservations r
      JOIN rooms rm ON rm.room_id = r.room_id
      JOIN users u ON u.user_id = r.user_id
      LEFT JOIN room_details rd ON rd.room_id = rm.room_id
      LEFT JOIN reservation_lifecycle rl ON rl.reservation_id = r.reservation_id
      LEFT JOIN room_keys rk ON rk.room_id = rm.room_id
      WHERE r.reservation_id = $1
    `;

    const params = [Number(id)];

    // Non-admin users must own the requested reservation.
    if (!["ADMIN", "SUPER_ADMIN"].includes(user.role)) {
      query += " AND r.user_id = $2";
      params.push(user.userId);
    }

    const result = await pool.query(query, params);

    if (result.rows.length === 0) {
      // Same response for missing and other users' reservations,
      // so the endpoint does not reveal whether another record exists.
      return res.status(404).json({
        error: "Reservation not found",
      });
    }

    return res.json(result.rows[0]);
  } catch (error) {
    console.error("Error fetching reservation:", error);

    return res.status(500).json({
      error: "Failed to fetch reservation",
    });
  }
};

const approveReservation = async (req, res) => {
  const reservationId = req.params.id;

  if (!req.session?.user) {
    return res.status(401).json({
      error: "Authentication required",
    });
  }

  if (!["ADMIN", "SUPER_ADMIN"].includes(req.session.user.role)) {
    return res.status(403).json({
      error: "Admin access required",
    });
  }
  if (!/^[1-9]\d*$/.test(reservationId)) {
    return res.status(400).json({
      error: "Invalid reservation ID",
    });
  }

  // Lock this reservation while processing approval to prevent concurrent updates.
  let client;
  let transactionStarted = false;

  try {
    await syncCompletedReservations(pool);
    client = await pool.connect();
    await client.query("BEGIN");
    transactionStarted = true;
    const reservationResult = await client.query(
      `
            SELECT
                reservation_id,
                user_id,
                room_id,
                attendee_count,
                reservation_date,
                start_time,
                end_time,
                purpose,
                status
            FROM reservations
            WHERE reservation_id = $1
            FOR UPDATE
            `, // Lock this reservation while it is being processed to prevent
      // concurrent approval operations from modifying it at the same time.
      [reservationId],
    );

    if (reservationResult.rows.length === 0) {
      await client.query("ROLLBACK");
      transactionStarted = false;

      return res.status(404).json({
        error: "Reservation not found",
      });
    }

    const reservation = reservationResult.rows[0];

    if (reservation.status !== "PENDING") {
      await client.query("ROLLBACK");
      transactionStarted = false;

      return res.status(400).json({
        error: `Reservation cannot be approved because its status is ${reservation.status}`,
      });
    }

    const roomResult = await client.query(
      `SELECT r.status, rd.college_id
       FROM rooms r
       LEFT JOIN room_details rd ON rd.room_id = r.room_id
       WHERE r.room_id = $1
       FOR UPDATE OF r`,
      [reservation.room_id],
    );

    if (roomResult.rows.length === 0) {
      await client.query("ROLLBACK");
      transactionStarted = false;

      return res.status(404).json({
        error: "Room not found",
      });
    }

    if (roomResult.rows[0].status !== "ACTIVE") {
      await client.query("ROLLBACK");
      transactionStarted = false;

      return res.status(400).json({
        error: "Room is no longer active",
      });
    }

    // Scoping:
    // - General university-wide venues (college_id IS NULL) are approved by Super Admin only.
    // - College rooms & college-hosted shared venues (college_id IS NOT NULL) are approved by that college's Admin (or Super Admin).
    if (req.session.user.role === "ADMIN" && req.session.user.collegeId) {
      const roomCollegeId = roomResult.rows[0].college_id;
      if (roomCollegeId === null || roomCollegeId === undefined) {
        await client.query("ROLLBACK");
        transactionStarted = false;
        return res.status(403).json({
          error: "General university-wide venues can only be approved by the University Super Admin",
        });
      }
      if (roomCollegeId !== req.session.user.collegeId) {
        await client.query("ROLLBACK");
        transactionStarted = false;
        return res.status(403).json({
          error: "You are only authorized to approve reservations for your assigned college",
        });
      }
    }

    // Re-check for conflicts before approval because another reservation
    // may have been approved after this request was created.
    const conflictResult = await client.query(
      `
            SELECT reservation_id
            FROM reservations
            WHERE room_id = $1
              AND reservation_date = $2
              AND status = 'APPROVED'
              AND reservation_id <> $3
              AND start_time < $5
              AND end_time > $4
            LIMIT 1
            `,
      [
        reservation.room_id,
        reservation.reservation_date,
        reservation.reservation_id,
        reservation.start_time,
        reservation.end_time,
      ],
    );

    if (conflictResult.rows.length > 0) {
      await client.query("ROLLBACK");
      transactionStarted = false;

      return res.status(409).json({
        error:
          "Cannot approve reservation because the room is already reserved for that time",
      });
    }
    await client.query(
      `
    UPDATE reservations
    SET
        status = 'APPROVED',
        approved_by = $1,
        approved_at = CURRENT_TIMESTAMP,
        updated_at = CURRENT_TIMESTAMP
    WHERE reservation_id = $2
    RETURNING reservation_id
    `,
      [req.session.user.userId, reservationId],
    );

    const { ensureReservationLifecycle } = require("./qrController");
    const lifecycle = await ensureReservationLifecycle(client, Number(reservationId));

    const approvedReservationResult = await client.query(
      `
    SELECT
        r.reservation_id,
        r.user_id,
        r.room_id,
        r.attendee_count,
        TO_CHAR(r.reservation_date, 'YYYY-MM-DD') AS reservation_date,
        r.start_time,
        r.end_time,
        r.purpose,
        CASE WHEN r.status IN ('CANCELLED', 'REJECTED') THEN r.status ELSE COALESCE(rl.reservation_status, r.status) END AS status,
        rl.qr_token,
        r.created_at,
        r.updated_at,
        r.approved_by,
        r.approved_at,
        r.rejected_by,
        r.rejected_at,
        r.cancelled_by,
        r.cancelled_at,
        r.cancellation_reason
    FROM reservations r
    LEFT JOIN reservation_lifecycle rl ON rl.reservation_id = r.reservation_id
    WHERE r.reservation_id = $1
    `,
      [reservationId],
    );

    await createNotification(client, {
      userId: reservation.user_id,
      title: "Reservation approved",
      message: "Your reservation request was approved.",
      link: "/my-reservations",
    });

    await client.query("COMMIT");
    transactionStarted = false;

    return res.status(200).json({
      message: "Reservation approved successfully",
      reservation: approvedReservationResult.rows[0],
    });
  } catch (error) {
    if (client && transactionStarted) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        console.error("Approval rollback failed:", rollbackError);
      }
    }

    console.error("Error approving reservation:", error);

    return res.status(500).json({
      error: "Failed to approve reservation",
    });
  } finally {
    if (client) {
      client.release();
    }
  }
};

const rejectReservation = async (req, res) => {
  const reservationId = req.params.id;
  const user = req.session?.user;

  if (!user) {
    return res.status(401).json({
      error: "Authentication required",
    });
  }

  if (!["ADMIN", "SUPER_ADMIN"].includes(user.role)) {
    return res.status(403).json({
      error: "Admin access required",
    });
  }

  const reason = req.body?.reason;
  const suggestions = req.body?.suggestions;

if (typeof reason !== "string" || !reason.trim()) {
  return res.status(400).json({
    error: "A rejection reason is required",
  });
}

if (
  suggestions !== undefined &&
  (!Array.isArray(suggestions) ||
    suggestions.some((suggestion) => !suggestion || typeof suggestion !== "object"))
) {
  return res.status(400).json({
    error: "Suggestions must be an array of room and time options",
  });
}

  if (!/^[1-9]\d*$/.test(reservationId)) {
    return res.status(400).json({
      error: "Invalid reservation ID",
    });
  }

  let client;
  let transactionStarted = false;

  try {
    client = await pool.connect();

    await client.query("BEGIN");
    transactionStarted = true;

    const reservationResult = await client.query(
      `
        SELECT reservation_id, user_id, room_id, reservation_date, start_time, end_time,
               attendee_count, status
        FROM reservations
        WHERE reservation_id = $1
        FOR UPDATE
      `,
      [Number(reservationId)],
    );

    if (reservationResult.rows.length === 0) {
      await client.query("ROLLBACK");
      transactionStarted = false;

      return res.status(404).json({
        error: "Reservation not found",
      });
    }

    const reservation = reservationResult.rows[0];

    // Scoping check for College Admin rejecting reservations
    if (req.session.user.role === "ADMIN" && req.session.user.collegeId) {
      const roomScopeRes = await client.query(
        `SELECT college_id FROM public.room_details WHERE room_id = $1`,
        [reservation.room_id]
      );
      const roomCollegeId = roomScopeRes.rows[0]?.college_id ?? null;
      if (roomCollegeId === null) {
        await client.query("ROLLBACK");
        transactionStarted = false;
        return res.status(403).json({
          error: "General university-wide venues can only be managed by the University Super Admin",
        });
      }
      if (roomCollegeId !== req.session.user.collegeId) {
        await client.query("ROLLBACK");
        transactionStarted = false;
        return res.status(403).json({
          error: "You are only authorized to decline reservations for your assigned college",
        });
      }
    }

    if (reservation.status !== "PENDING") {
      await client.query("ROLLBACK");
      transactionStarted = false;

      return res.status(400).json({
        error: `Reservation cannot be rejected because its status is ${reservation.status}`,
      });
    }

    const result = await client.query(
      `
        UPDATE reservations
      SET
  status = 'REJECTED',
  rejected_by = $1,
  rejected_at = CURRENT_TIMESTAMP,
  rejection_reason = $2,
  updated_at = CURRENT_TIMESTAMP
WHERE reservation_id = $3
        RETURNING
          reservation_id,
          user_id,
          room_id,
          attendee_count,
          TO_CHAR(reservation_date, 'YYYY-MM-DD') AS reservation_date,
          start_time,
          end_time,
          purpose,
          status,
          created_at,
          updated_at,
          approved_by,
          approved_at,
          cancelled_by,
          cancelled_at,
          cancellation_reason,
          rejection_reason
      `,
     [Number(req.session.user.userId), reason.trim(), Number(reservationId)],
    );

    await client.query(
      `UPDATE reservation_lifecycle
       SET reservation_status = 'REJECTED', updated_at = CURRENT_TIMESTAMP
       WHERE reservation_id = $1`,
      [Number(reservationId)],
    );

    if (suggestions?.length) {
      for (const suggestion of suggestions) {
        const suggestionRoomId = Number(suggestion.room_id);
        const suggestionDate = suggestion.suggested_date;
        const suggestionStart = suggestion.suggested_start_time;
        const suggestionEnd = suggestion.suggested_end_time;

        if (
          !Number.isInteger(suggestionRoomId) ||
          suggestionRoomId < 1 ||
          !isValidReservationDate(suggestionDate) ||
          !isValidReservationTime(suggestionStart) ||
          !isValidReservationTime(suggestionEnd) ||
          suggestionStart >= suggestionEnd
        ) {
          await client.query("ROLLBACK");
          transactionStarted = false;
          return res.status(400).json({
            error: "Each suggestion must contain a valid room, date, and time",
          });
        }

        const room = await client.query(
          `SELECT r.room_id, r.capacity, rd.college_id
           FROM public.rooms r
           LEFT JOIN public.room_details rd ON rd.room_id = r.room_id
           WHERE r.room_id = $1 AND r.status = 'ACTIVE' AND COALESCE(rd.is_deleted, FALSE) = FALSE`,
          [suggestionRoomId],
        );
        if (!room.rowCount) {
          await client.query("ROLLBACK");
          transactionStarted = false;
          return res.status(400).json({
            error: "Suggested rooms must be active",
          });
        }

        // College Scoping: College Admin can ONLY suggest rooms within their college or shared campus venues
        if (user.role === "ADMIN" && user.collegeId) {
          const suggestedCollegeId = room.rows[0].college_id;
          if (suggestedCollegeId !== null && suggestedCollegeId !== user.collegeId) {
            await client.query("ROLLBACK");
            transactionStarted = false;
            return res.status(400).json({
              error: "You can only suggest rooms within your assigned college or shared campus venues",
            });
          }
        }
        if (suggestionDate < new Date().toISOString().slice(0, 10)) {
          await client.query("ROLLBACK");
          transactionStarted = false;
          return res.status(400).json({
            error: "Suggested dates cannot be in the past",
          });
        }
        if (reservation.attendee_count > room.rows[0].capacity) {
          await client.query("ROLLBACK");
          transactionStarted = false;
          return res.status(400).json({
            error: "Suggested room capacity is too small for this reservation",
          });
        }

        const semester = await client.query(
          `SELECT 1 FROM semesters
           WHERE is_current = TRUE
             AND $1::date >= start_date
             AND $1::date < end_date`,
          [suggestionDate],
        );
        if (!semester.rowCount) {
          await client.query("ROLLBACK");
          transactionStarted = false;
          return res.status(400).json({
            error: "Suggested dates must be within the current semester",
          });
        }

        const conflict = await client.query(
          `SELECT 1
           FROM reservations
           WHERE room_id = $1
             AND reservation_date = $2
             AND status = 'APPROVED'
             AND start_time < $4
             AND end_time > $3
           LIMIT 1`,
          [suggestionRoomId, suggestionDate, suggestionStart, suggestionEnd],
        );
        if (conflict.rowCount) {
          await client.query("ROLLBACK");
          transactionStarted = false;
          return res.status(409).json({
            error: "One of the suggested rooms is already reserved for that time",
          });
        }

        await client.query(
          `INSERT INTO reservation_suggestions
             (reservation_id, room_id, suggested_date, suggested_start_time,
              suggested_end_time, message, created_by)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            Number(reservationId),
            suggestionRoomId,
            suggestionDate,
            suggestionStart,
            suggestionEnd,
            typeof suggestion.message === "string" ? suggestion.message.trim() || null : null,
            user.userId,
          ],
        );
      }
    }

    await createNotification(client, {
      userId: reservation.user_id,
      title: "Reservation rejected",
      message: suggestions?.length
        ? `Your reservation request was rejected: ${reason.trim()} An alternative room suggestion is available.`
        : `Your reservation request was rejected: ${reason.trim()}`,
      link: "/my-reservations",
    });

    await client.query("COMMIT");
    transactionStarted = false;

    return res.status(200).json({
      message: "Reservation rejected successfully",
      reservation: result.rows[0],
    });
  } catch (error) {
    if (client && transactionStarted) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        console.error("Rollback failed:", rollbackError);
      }
    }

    console.error("Error rejecting reservation:", error);

    return res.status(500).json({
      error: "Failed to reject reservation",
    });
  } finally {
    if (client) {
      client.release();
    }
  }
};

const cancelReservation = async (req, res) => {
  const reservationId = req.params.id;
  const user = req.session?.user;
  const { cancellation_reason } = req.body || {};

  if (!user) {
    return res.status(401).json({
      error: "Authentication required",
    });
  }

  if (!/^[1-9]\d*$/.test(reservationId)) {
    return res.status(400).json({
      error: "Invalid reservation ID",
    });
  }

  if (
    cancellation_reason !== undefined &&
    cancellation_reason !== null &&
    typeof cancellation_reason !== "string"
  ) {
    return res.status(400).json({
      error: "Cancellation reason must be a string",
    });
  }

  if (
    cancellation_reason === undefined ||
    cancellation_reason === null ||
    !cancellation_reason.trim()
  ) {
    return res.status(400).json({
      error: "A cancellation reason is required",
    });
  }

  // Update the reservation and audit fields atomically so the cancellation cannot partially apply.
  let client;
  let transactionStarted = false;

  try {
    await syncCompletedReservations(pool);
    client = await pool.connect();

    await client.query("BEGIN");
    transactionStarted = true;

    const reservationResult = await client.query(
      `
            SELECT r.reservation_id, r.user_id, r.status, rl.reservation_status AS lifecycle_status
            FROM reservations r
            LEFT JOIN reservation_lifecycle rl ON rl.reservation_id = r.reservation_id
            WHERE r.reservation_id = $1
            FOR UPDATE OF r
            `,
      [Number(reservationId)],
    );

    if (reservationResult.rows.length === 0) {
      await client.query("ROLLBACK");
      transactionStarted = false;

      return res.status(404).json({
        error: "Reservation not found",
      });
    }

    const reservation = reservationResult.rows[0];

    const isAdmin = user.role === "ADMIN";
    const isOwner = Number(reservation.user_id) === Number(user.userId);

    if (!isAdmin && !isOwner) {
      await client.query("ROLLBACK");
      transactionStarted = false;

      return res.status(403).json({
        error: "You can only cancel your own reservations",
      });
    }

    if (!["PENDING", "APPROVED"].includes(reservation.status)) {
      await client.query("ROLLBACK");
      transactionStarted = false;

      return res.status(400).json({
        error: `Reservation cannot be cancelled because its status is ${reservation.status}`,
      });
    }

    // A reservation whose key is already picked up (or that has concluded via
    // the QR lifecycle) cannot be cancelled; the holder must check out instead.
    if (reservation.lifecycle_status && reservation.lifecycle_status !== "APPROVED") {
      await client.query("ROLLBACK");
      transactionStarted = false;

      return res.status(400).json({
        error: reservation.lifecycle_status === "CHECKED_IN"
          ? "Reservation is checked in. Return the key with a check-out scan instead of cancelling."
          : `Reservation cannot be cancelled because its status is ${reservation.lifecycle_status}`,
      });
    }

    const result = await client.query(
      `
            UPDATE reservations
            SET
                status = 'CANCELLED',
                cancelled_by = $1,
                cancelled_at = CURRENT_TIMESTAMP,
                cancellation_reason = $2,
                updated_at = CURRENT_TIMESTAMP
            WHERE reservation_id = $3
            RETURNING
                reservation_id,
                user_id,
                room_id,
                  attendee_count,
                TO_CHAR(reservation_date, 'YYYY-MM-DD') AS reservation_date,
                start_time,
                end_time,
                purpose,
                status,
                created_at,
                updated_at,
                approved_by,
                approved_at,
                cancelled_by,
                cancelled_at,
                cancellation_reason
            `,
      [Number(user.userId), cancellation_reason.trim(), Number(reservationId)],
    );

    // Keep the QR lifecycle record in sync so the cancelled reservation can't be scanned.
    await client.query(
      `UPDATE reservation_lifecycle
       SET reservation_status = 'CANCELLED', updated_at = CURRENT_TIMESTAMP
       WHERE reservation_id = $1`,
      [Number(reservationId)],
    );

    if (isAdmin) {
      await createNotification(client, {
        userId: reservation.user_id,
        title: "Reservation cancelled",
        message: "Your reservation was cancelled by an administrator.",
        link: "/my-reservations",
      });
    } else {
      await notifyAdmins(client, {
        title: "Reservation cancelled",
        message: "A user cancelled a reservation.",
        link: "/manage-reservations",
      });
    }

    await client.query("COMMIT");
    transactionStarted = false;

    return res.status(200).json({
      message: "Reservation cancelled successfully",
      reservation: result.rows[0],
    });
  } catch (error) {
    if (client && transactionStarted) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        console.error("Cancellation rollback failed:", rollbackError);
      }
    }

    console.error("Error cancelling reservation:", error);

    return res.status(500).json({
      error: "Failed to cancel reservation",
    });
  } finally {
    if (client) {
      client.release();
    }
  }
};

const getReservationAvailability = async (req, res) => {
  try {
    await syncCompletedReservations(pool);
    const result = await pool.query(`
      SELECT
        room_id,
        TO_CHAR(reservation_date, 'YYYY-MM-DD') AS reservation_date,
        TO_CHAR(start_time, 'HH24:MI') AS start_time,
        TO_CHAR(end_time, 'HH24:MI') AS end_time,
        'APPROVED' AS status
      FROM reservations
      WHERE status = 'APPROVED'
      UNION ALL
      SELECT
        b.room_id,
        TO_CHAR(d.d::date, 'YYYY-MM-DD') AS reservation_date,
        CASE
          WHEN d.d::date = b.start_date THEN TO_CHAR(b.start_time, 'HH24:MI')
          ELSE '00:00'
        END AS start_time,
        CASE
          WHEN d.d::date = b.end_date THEN TO_CHAR(b.end_time, 'HH24:MI')
          ELSE '23:59'
        END AS end_time,
        'BLACKOUT' AS status
      FROM room_blackouts b
      CROSS JOIN LATERAL generate_series(b.start_date::timestamp, b.end_date::timestamp, '1 day'::interval) d(d)
      ORDER BY reservation_date, start_time
    `);

    return res.json(result.rows);
  } catch (error) {
    return handleErrorResponse(error, res, "Failed to fetch reservation availability");
  }
};

const getReservationSuggestions = async (req, res) => {
  const user = req.session?.user;
  const reservationId = Number(req.params.id);

  if (!user) return res.status(401).json({ error: "Authentication required" });
  if (!Number.isInteger(reservationId) || reservationId < 1) {
    return res.status(400).json({ error: "Invalid reservation ID" });
  }

  try {
    const result = await pool.query(
      `SELECT
         rs.suggestion_id,
         rs.reservation_id,
         rs.room_id,
         rm.room_name,
         rm.room_type,
         rm.location,
         rm.capacity,
         TO_CHAR(rs.suggested_date, 'YYYY-MM-DD') AS suggested_date,
         TO_CHAR(rs.suggested_start_time, 'HH24:MI') AS suggested_start_time,
         TO_CHAR(rs.suggested_end_time, 'HH24:MI') AS suggested_end_time,
         rs.message,
         rs.created_at,
         rs.used_at
       FROM reservation_suggestions rs
       JOIN reservations r ON r.reservation_id = rs.reservation_id
       JOIN rooms rm ON rm.room_id = rs.room_id
       WHERE rs.reservation_id = $1
         AND ($2 = 'ADMIN' OR r.user_id = $3)
       ORDER BY rs.created_at DESC, rs.suggestion_id DESC`,
      [reservationId, user.role, user.userId],
    );

    return res.json({ suggestions: result.rows });
  } catch (error) {
    console.error("Get reservation suggestions error:", error);
    return res.status(500).json({ error: "Failed to load reservation suggestions" });
  }
};

const bookReservationSuggestion = async (req, res) => {
  const user = req.session?.user;
  const suggestionId = Number(req.params.suggestionId);

  if (!user) return res.status(401).json({ error: "Authentication required" });
  if (!Number.isInteger(suggestionId) || suggestionId < 1) {
    return res.status(400).json({ error: "Invalid suggestion ID" });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const suggestionResult = await client.query(
      `SELECT
         rs.suggestion_id,
         rs.reservation_id,
         rs.room_id,
         rs.suggested_date,
         rs.suggested_start_time,
         rs.suggested_end_time,
         rs.message,
         r.user_id,
         r.purpose,
         r.attendee_count
       FROM reservation_suggestions rs
       JOIN reservations r ON r.reservation_id = rs.reservation_id
       WHERE rs.suggestion_id = $1
         AND rs.used_at IS NULL
         AND ($2 = 'ADMIN' OR r.user_id = $3)
       FOR UPDATE`,
      [suggestionId, user.role, user.userId],
    );

    if (!suggestionResult.rowCount) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Reservation suggestion not found or already used" });
    }

    const suggestion = suggestionResult.rows[0];
    const reservation = await client.query(
      `INSERT INTO reservations
         (user_id, room_id, reservation_date, start_time, end_time,
          purpose, attendee_count)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING reservation_id, status`,
      [
        suggestion.user_id,
        suggestion.room_id,
        suggestion.suggested_date,
        suggestion.suggested_start_time,
        suggestion.suggested_end_time,
        suggestion.purpose,
        suggestion.attendee_count,
      ],
    );

    const bookedReservation = reservation.rows[0];

    await client.query(
      `UPDATE reservation_suggestions
       SET used_at = CURRENT_TIMESTAMP, used_by = $1
       WHERE suggestion_id = $2`,
      [user.userId, suggestionId],
    );

    await notifyAdmins(client, {
      title: "Suggested reservation requested",
      message: "A user submitted a reservation based on an administrator suggestion.",
      link: "/manage-reservations",
    });

    await client.query("COMMIT");
    return res.status(201).json({
      message: "Suggested reservation submitted successfully",
      reservation: reservation.rows[0],
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("Book reservation suggestion error:", error);
    return res.status(409).json({
      error: "The suggested room and time are no longer available",
    });
  } finally {
    client.release();
  }
};

const getReservationHistory = async (req, res) => {
  const user = req.session?.user;
  const reservationId = Number(req.params.id);

  if (!user) return res.status(401).json({ error: "Authentication required" });
  if (!Number.isInteger(reservationId) || reservationId < 1) {
    return res.status(400).json({ error: "Invalid reservation ID" });
  }

  try {
    const resCheck = await pool.query(
      "SELECT reservation_id, user_id FROM public.reservations WHERE reservation_id = $1",
      [reservationId]
    );

    if (resCheck.rowCount === 0) {
      return res.status(404).json({ error: "Reservation not found" });
    }

    if (user.role !== "ADMIN" && Number(resCheck.rows[0].user_id) !== Number(user.userId)) {
      return res.status(403).json({ error: "You are not authorized to view this reservation history" });
    }

    const history = await pool.query(
      `SELECT
         h.history_id,
         h.reservation_id,
         h.old_status,
         h.new_status,
         h.changed_by,
         h.reason,
         h.changed_at,
         TRIM(CONCAT(u.first_name, ' ', u.last_name)) AS changed_by_name,
         r.role_name AS changed_by_role
       FROM public.reservation_status_history h
       LEFT JOIN public.users u ON u.user_id = h.changed_by
       LEFT JOIN public.roles r ON r.role_id = u.role_id
       WHERE h.reservation_id = $1
       ORDER BY h.changed_at ASC, h.history_id ASC`,
      [reservationId]
    );

    return res.json({ history: history.rows });
  } catch (error) {
    return handleErrorResponse(error, res, "Failed to load reservation history");
  }
};

// GET /api/reservations/reports/summary (Admin only)
const getReservationReports = async (req, res) => {
  if (!req.session?.user || !["ADMIN", "SUPER_ADMIN"].includes(req.session.user.role)) {
    return res.status(403).json({ error: "Admin access required" });
  }

  try {
    const statusCounts = await pool.query(`
      SELECT status, COUNT(*)::int AS count
      FROM public.reservations
      GROUP BY status
    `);

    const roomUtilization = await pool.query(`
      SELECT rm.room_id, rm.room_name, rm.room_type, COUNT(r.reservation_id)::int AS total_reservations
      FROM public.rooms rm
      LEFT JOIN public.reservations r ON r.room_id = rm.room_id
      GROUP BY rm.room_id, rm.room_name, rm.room_type
      ORDER BY total_reservations DESC
    `);

    const monthlyTrends = await pool.query(`
      SELECT TO_CHAR(reservation_date, 'YYYY-MM') AS month, COUNT(*)::int AS total_reservations
      FROM public.reservations
      GROUP BY TO_CHAR(reservation_date, 'YYYY-MM')
      ORDER BY month DESC
      LIMIT 6
    `);

    const recentAuditActivity = await pool.query(`
      SELECT log_id, action_type, entity_type, entity_id, created_at
      FROM public.admin_audit_logs
      ORDER BY created_at DESC
      LIMIT 10
    `);

    return res.json({
      statusCounts: statusCounts.rows,
      roomUtilization: roomUtilization.rows,
      monthlyTrends: monthlyTrends.rows,
      recentAuditActivity: recentAuditActivity.rows,
    });
  } catch (error) {
    return handleErrorResponse(error, res, "Failed to load reservation reports");
  }
};

module.exports = {
  createReservation,
  getReservations,
  getReservationById,
  approveReservation,
  rejectReservation,
  cancelReservation,
  getReservationAvailability,
  getReservationSuggestions,
  bookReservationSuggestion,
  getReservationHistory,
  getReservationReports,
};
