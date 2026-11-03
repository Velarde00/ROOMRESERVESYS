const pool = require("../../db");

const getRooms = async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT * FROM rooms ORDER BY room_id"
    );

    res.json(result.rows);
  } catch (error) {
    console.error("Error fetching rooms:", error);
    res.status(500).json({
      error: "Failed to fetch rooms",
    });
  }
};

const createRoom = async (req, res) => {
  // Require an authenticated session.
  if (!req.session?.user) {
    return res.status(401).json({
      error: "Authentication required",
    });
  }

  // Only administrators may create rooms.
  if (req.session.user.role !== "ADMIN") {
    return res.status(403).json({
      error: "Admin access required",
    });
  }

  const { room_name, room_type = "GENERAL", capacity, location, status = "ACTIVE" } =
    req.body || {};

  // Validate room name.
  if (
    typeof room_name !== "string" ||
    !room_name.trim() ||
    room_name.trim().length > 100
  ) {
    return res.status(400).json({
      error: "Room name is required and must not exceed 100 characters",
    });
  }

  if (
    typeof room_type !== "string" ||
    !room_type.trim() ||
    room_type.trim().length > 50
  ) {
    return res.status(400).json({
      error: "Room type is required and must not exceed 50 characters",
    });
  }

  // Validate capacity as a positive integer.
  if (
    !(
      typeof capacity === "number" ||
      (typeof capacity === "string" && /^\d+$/.test(capacity))
    ) ||
    !Number.isSafeInteger(Number(capacity)) ||
    Number(capacity) <= 0
  ) {
    return res.status(400).json({
      error: "Capacity must be a positive integer",
    });
  }
  // Validate location.
  if (
    typeof location !== "string" ||
    !location.trim() ||
    location.trim().length > 100
  ) {
    return res.status(400).json({
      error: "Location is required and must not exceed 100 characters",
    });
  }

  // Validate room status.
  const allowedStatuses = ["ACTIVE", "MAINTENANCE", "INACTIVE"];

  if (
    typeof status !== "string" ||
    !allowedStatuses.includes(status)
  ) {
    return res.status(400).json({
      error: "Status must be ACTIVE, MAINTENANCE, or INACTIVE",
    });
  }

  try {
    const result = await pool.query(
      `INSERT INTO rooms (room_name, room_type, capacity, location, status)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [
        room_name.trim(),
        room_type.trim().toUpperCase(),
        Number(capacity),
        location.trim(),
        status,
      ]
    );

    return res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error("Error creating room:", error);

    return res.status(500).json({
      error: "Failed to create room",
    });
  }
};


const updateRoomStatus = async (req, res) => {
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

  const { status } = req.body || {};
  const allowedStatuses = ["ACTIVE", "MAINTENANCE", "INACTIVE"];

  if (!allowedStatuses.includes(status)) {
    return res.status(400).json({
      error: "Status must be ACTIVE or INACTIVE",
    });
  }

  try {
    const result = await pool.query(
      `UPDATE rooms
       SET status = $1
       WHERE room_id = $2
       RETURNING *`,
      [status, req.params.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: "Room not found",
      });
    }

    return res.json(result.rows[0]);
  } catch (error) {
    console.error("Error updating room status:", error);

    return res.status(500).json({
      error: "Failed to update room status",
    });
  }
};

const updateRoom = async (req, res) => {
  if (!req.session?.user) return res.status(401).json({ error: "Authentication required" });
  if (req.session.user.role !== "ADMIN") return res.status(403).json({ error: "Admin access required" });

  const { room_name, room_type, location, capacity, status } = req.body || {};
  const allowedStatuses = ["ACTIVE", "MAINTENANCE", "INACTIVE"];
  if (typeof room_name !== "string" || !room_name.trim() || room_name.trim().length > 100 ||
      typeof room_type !== "string" || !room_type.trim() || room_type.trim().length > 50 ||
      typeof location !== "string" || !location.trim() || location.trim().length > 100 ||
      !Number.isSafeInteger(Number(capacity)) || Number(capacity) <= 0 ||
      !allowedStatuses.includes(status)) {
    return res.status(400).json({ error: "Invalid room details" });
  }

  try {
    const result = await pool.query(
      `UPDATE rooms
       SET room_name = $1, room_type = $2, location = $3, capacity = $4, status = $5
       WHERE room_id = $6
       RETURNING *`,
      [room_name.trim(), room_type.trim().toUpperCase(), location.trim(), Number(capacity), status, req.params.id],
    );
    if (!result.rowCount) return res.status(404).json({ error: "Room not found" });
    return res.json(result.rows[0]);
  } catch (error) {
    console.error("Error updating room:", error);
    return res.status(500).json({ error: "Failed to update room" });
  }
};


module.exports = {
  getRooms,
  createRoom,
  updateRoomStatus,
  updateRoom,
};