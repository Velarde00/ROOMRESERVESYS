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

    const timeResult = await pool.query(`SELECT $1::time < $2::time AS valid`, [
      start_time,
      end_time,
    ]);

    if (!timeResult.rows[0].valid) {
      return res.status(400).json({
        error: "End time must be later than start time",
      });
    }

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
					RETURNING *`,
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
      `SELECT *
       FROM reservations
       ORDER BY reservation_date, start_time`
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
      `SELECT *
       FROM reservations
       WHERE reservation_id = $1`,
      [id]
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

module.exports = {
  createReservation,
  getReservations,
  getReservationById,
};