const pool = require("../../db");
const { createNotification } = require("../services/notificationService");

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

  // Admin reservation creation is pending the team's policy decision.
  if (user.role === "ADMIN") {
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
  "SELECT room_id, status, capacity FROM rooms WHERE room_id = $1",
  [roomId],
);

    if (roomResult.rows.length === 0) {
      return res.status(404).json({
        error: "Room not found",
      });
    }

    if (roomResult.rows[0].status !== "ACTIVE") {
      return res.status(400).json({
        error: "Room is not available for reservation",
      });
    }

    if (attendee_count > roomResult.rows[0].capacity) {
  return res.status(400).json({
    error: `Attendee count exceeds room capacity of ${roomResult.rows[0].capacity}`,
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
    console.error("Error creating reservation:", error);

    return res.status(500).json({
      error: "Failed to create reservation",
    });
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
   let query = `
  SELECT
    r.reservation_id,
    r.user_id,
    r.room_id,
    u.first_name,
    u.last_name,
    u.school_id,
    rm.room_name,
    rm.location,
    r.attendee_count,
    TO_CHAR(r.reservation_date, 'YYYY-MM-DD') AS reservation_date,
    r.start_time,
    r.end_time,
    r.purpose,
    r.status,
    r.created_at,
    r.updated_at,
    r.approved_by,
    r.approved_at,
    r.cancelled_by,
    r.cancelled_at,
    r.cancellation_reason,
    r.rejection_reason
  FROM reservations r
  JOIN users u ON u.user_id = r.user_id
  JOIN rooms rm ON rm.room_id = r.room_id
`;
    const params = [];

    // Admins can see every reservation.
    // Other authenticated users can see only their own.
   if (user.role !== "ADMIN") {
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
    let query = `
      SELECT
        r.reservation_id,
        r.user_id,
        r.room_id,
        rm.room_name,
        rm.location,
        u.school_id,
        r.attendee_count,
        TO_CHAR(r.reservation_date, 'YYYY-MM-DD') AS reservation_date,
        r.start_time,
        r.end_time,
        r.purpose,
        r.status,
        r.created_at,
        r.updated_at,
        r.approved_by,
        r.approved_at,
        r.cancelled_by,
        r.cancelled_at,
        r.cancellation_reason,
        r.rejection_reason
      FROM reservations r
      JOIN rooms rm ON rm.room_id = r.room_id
      JOIN users u ON u.user_id = r.user_id
      WHERE r.reservation_id = $1
    `;

    const params = [Number(id)];

    // Non-admin users must own the requested reservation.
    if (user.role !== "ADMIN") {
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

  if (req.session.user.role !== "ADMIN") {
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
      `
    SELECT status
    FROM rooms
    WHERE room_id = $1
    FOR UPDATE
  `,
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

    const approvedReservationResult = await client.query(
      `
    SELECT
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
        cancellation_reason
    FROM reservations
    WHERE reservation_id = $1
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

  if (user.role !== "ADMIN") {
    return res.status(403).json({
      error: "Admin access required",
    });
  }

  const reason = req.body?.reason;

if (typeof reason !== "string" || !reason.trim()) {
  return res.status(400).json({
    error: "A rejection reason is required",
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
        SELECT reservation_id, user_id, status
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

    await createNotification(client, {
      userId: reservation.user_id,
      title: "Reservation rejected",
      message: `Your reservation request was rejected: ${reason.trim()}`,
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
    client = await pool.connect();

    await client.query("BEGIN");
    transactionStarted = true;

    const reservationResult = await client.query(
      `
            SELECT reservation_id, user_id, status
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
    const result = await pool.query(`
      SELECT
        room_id,
        TO_CHAR(reservation_date, 'YYYY-MM-DD') AS reservation_date,
        TO_CHAR(start_time, 'HH24:MI') AS start_time,
        TO_CHAR(end_time, 'HH24:MI') AS end_time
      FROM reservations
      WHERE status = 'APPROVED'
      ORDER BY reservation_date, start_time
    `);

    return res.json(result.rows);
  } catch (error) {
    console.error("Error fetching reservation availability:", error);

    return res.status(500).json({
      error: "Failed to fetch reservation availability",
    });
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
};
