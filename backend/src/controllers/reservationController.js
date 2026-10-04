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

module.exports = {
  createReservation,
};
