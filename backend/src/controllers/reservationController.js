const pool = require("../../db");

const createReservation = async (req, res) => {
  try {
    const {
      user_id,
      room_id,
      reservation_date,
      start_time,
      end_time,
      purpose,
    } = req.body;

    if (
      !user_id ||
      !room_id ||
      !reservation_date ||
      !start_time ||
      !end_time ||
      !purpose
    ) {
      return res.status(400).json({
        error: "All reservation fields are required",
      });
    }

    // Verify the request references a real user before checking room availability.
    const userResult = await pool.query(
      "SELECT user_id FROM users WHERE user_id = $1",
      [user_id],
    );

    if (userResult.rows.length === 0) {
      return res.status(404).json({
        error: "User not found",
      });
    }

    const roomResult = await pool.query(
      "SELECT room_id, status FROM rooms WHERE room_id = $1",
      [room_id],
    );

    if (roomResult.rows.length === 0) {
      return res.status(404).json({
        error: "Room not found",
      });
    }

    const room = roomResult.rows[0];

    if (room.status !== "ACTIVE") {
      return res.status(400).json({
        error: "Room is not available for reservation",
      });
    }

    // Ensure the end time is later than the start time.
    const timeResult = await pool.query(`SELECT $1::time < $2::time AS valid`, [
      start_time,
      end_time,
    ]);

    if (!timeResult.rows[0].valid) {
      return res.status(400).json({
        error: "End time must be later than start time",
      });
    }

    // Only APPROVED reservations block a room.
    // PENDING requests can overlap so the admin can decide which request to approve.
    const conflictResult = await pool.query(
      `SELECT reservation_id
     FROM reservations
     WHERE room_id = $1
       AND reservation_date = $2
       AND status = 'APPROVED'
       AND start_time < $4
       AND end_time > $3`,
      [room_id, reservation_date, start_time, end_time],
    );

    if (conflictResult.rows.length > 0) {
      return res.status(409).json({
        error: "Room is already reserved during this time",
      });
    }

    const result = await pool.query(
      `INSERT INTO reservations
      (user_id, room_id, reservation_date, start_time, end_time, purpose)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING
          reservation_id,
          user_id,
          room_id,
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
          cancellation_reason`,
      [user_id, room_id, reservation_date, start_time, end_time, purpose],
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error("Error creating reservation:", error);

    res.status(500).json({
      error: "Failed to create reservation",
    });
  }
};

const getReservations = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
      reservation_id,
      user_id,
      room_id,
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
   FROM reservations
   ORDER BY reservation_date, start_time`,
    );

    res.json(result.rows);
  } catch (error) {
    console.error("Error fetching reservations:", error);

    res.status(500).json({
      error: "Failed to fetch reservations",
    });
  }
};

const getReservationById = async (req, res) => {
  try {
    const { id } = req.params;

    const result = await pool.query(
      `SELECT
      reservation_id,
      user_id,
      room_id,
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
   FROM reservations
   WHERE reservation_id = $1`,
      [id],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: "Reservation not found",
      });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error("Error fetching reservation:", error);

    res.status(500).json({
      error: "Failed to fetch reservation",
    });
  }
};

const approveReservation = async (req, res) => {
  const reservationId = req.params.id;

  if (!req.session.user) {
    return res.status(401).json({
      error: "Authentication required",
    });
  }

  if (req.session.user.role !== "ADMIN") {
    return res.status(403).json({
      error: "Admin access required",
    });
  }

  // Lock this reservation while processing approval to prevent concurrent updates.
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    const reservationResult = await client.query(
      `
            SELECT
                reservation_id,
                user_id,
                room_id,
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

      return res.status(404).json({
        error: "Reservation not found",
      });
    }

    const reservation = reservationResult.rows[0];

    if (reservation.status !== "PENDING") {
      await client.query("ROLLBACK");

      return res.status(400).json({
        error: `Reservation cannot be approved because its status is ${reservation.status}`,
      });
    }

    const roomResult = await client.query(
      `
            SELECT status
            FROM rooms
            WHERE room_id = $1
            `,
      [reservation.room_id],
    );

    if (roomResult.rows.length === 0) {
      await client.query("ROLLBACK");

      return res.status(404).json({
        error: "Room not found",
      });
    }

    if (roomResult.rows[0].status !== "ACTIVE") {
      await client.query("ROLLBACK");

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
    FROM reservations
    WHERE reservation_id = $1
    `,
      [reservationId],
    );

    await client.query("COMMIT");

    return res.status(200).json({
      message: "Reservation approved successfully",
      reservation: approvedReservationResult.rows[0],
    });
  } catch (error) {
    await client.query("ROLLBACK");

    console.error("Error approving reservation:", error);

    return res.status(500).json({
      error: "Failed to approve reservation",
    });
  } finally {
    client.release();
  }
};

const rejectReservation = async (req, res) => {
  const reservationId = req.params.id;

  if (!req.session.user) {
    return res.status(401).json({
      error: "Authentication required",
    });
  }

  if (req.session.user.role !== "ADMIN") {
    return res.status(403).json({
      error: "Admin access required",
    });
  }

  try {
    const reservationResult = await pool.query(
      `
      SELECT
          reservation_id,
          status
      FROM reservations
      WHERE reservation_id = $1
      `,
      [reservationId],
    );

    if (reservationResult.rows.length === 0) {
      return res.status(404).json({
        error: "Reservation not found",
      });
    }

    const reservation = reservationResult.rows[0];

    if (reservation.status !== "PENDING") {
      return res.status(400).json({
        error: `Reservation cannot be rejected because its status is ${reservation.status}`,
      });
    }

    const result = await pool.query(
      `
      UPDATE reservations
      SET
          status = 'REJECTED',
          updated_at = CURRENT_TIMESTAMP
      WHERE reservation_id = $1
      RETURNING
          reservation_id,
          user_id,
          room_id,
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
      [reservationId],
    );

    return res.status(200).json({
      message: "Reservation rejected successfully",
      reservation: result.rows[0],
    });
  } catch (error) {
    console.error("Error rejecting reservation:", error);

    return res.status(500).json({
      error: "Failed to reject reservation",
    });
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
      [Number(user.userId), cancellation_reason || null, Number(reservationId)],
    );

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

module.exports = {
  createReservation,
  getReservations,
  getReservationById,
  approveReservation,
  rejectReservation,
  cancelReservation,
};
