const pool = require("../../db");
const { handleErrorResponse } = require("../middleware/dbErrorMapper");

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

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const result = await client.query(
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

    const createdRoom = result.rows[0];

    await client.query(
      `INSERT INTO public.admin_audit_logs (user_id, action_type, entity_type, entity_id, details, ip_address, user_agent)
       VALUES ($1, 'ROOM_CREATE', 'ROOM', $2, $3, $4, $5)`,
      [
        req.session?.user?.userId || null,
        String(createdRoom.room_id),
        JSON.stringify({ room_name: createdRoom.room_name, capacity: createdRoom.capacity, location: createdRoom.location }),
        req.ip || null,
        req.headers["user-agent"] || null,
      ]
    );

    await client.query("COMMIT");

    return res.status(201).json(createdRoom);
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("Error creating room:", error);

    return res.status(500).json({
      error: "Failed to create room",
    });
  } finally {
    client.release();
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

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const result = await client.query(
      `UPDATE rooms
       SET status = $1
       WHERE room_id = $2
       RETURNING *`,
      [status, req.params.id]
    );

    if (result.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({
        error: "Room not found",
      });
    }

    await client.query(
      `INSERT INTO public.admin_audit_logs (user_id, action_type, entity_type, entity_id, details, ip_address, user_agent)
       VALUES ($1, 'ROOM_STATUS_CHANGE', 'ROOM', $2, $3, $4, $5)`,
      [
        req.session?.user?.userId || null,
        String(req.params.id),
        JSON.stringify({ new_status: status }),
        req.ip || null,
        req.headers["user-agent"] || null,
      ]
    );

    await client.query("COMMIT");

    return res.json(result.rows[0]);
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("Error updating room status:", error);

    return res.status(500).json({
      error: "Failed to update room status",
    });
  } finally {
    client.release();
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

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const result = await client.query(
      `UPDATE rooms
       SET room_name = $1, room_type = $2, location = $3, capacity = $4, status = $5
       WHERE room_id = $6
       RETURNING *`,
      [room_name.trim(), room_type.trim().toUpperCase(), location.trim(), Number(capacity), status, req.params.id],
    );
    if (!result.rowCount) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Room not found" });
    }

    await client.query(
      `INSERT INTO public.admin_audit_logs (user_id, action_type, entity_type, entity_id, details, ip_address, user_agent)
       VALUES ($1, 'ROOM_UPDATE', 'ROOM', $2, $3, $4, $5)`,
      [
        req.session?.user?.userId || null,
        String(req.params.id),
        JSON.stringify({
          room_name: room_name.trim(),
          room_type: room_type.trim().toUpperCase(),
          location: location.trim(),
          capacity: Number(capacity),
          status,
        }),
        req.ip || null,
        req.headers["user-agent"] || null,
      ]
    );

    await client.query("COMMIT");

    return res.json(result.rows[0]);
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("Error updating room:", error);
    return res.status(500).json({ error: "Failed to update room" });
  } finally {
    client.release();
  }
};


// GET /api/rooms/:id/blackouts
const getRoomBlackouts = async (req, res) => {
  const roomId = Number(req.params.id);
  if (!Number.isInteger(roomId) || roomId < 1) {
    return res.status(400).json({ error: "Invalid room ID" });
  }

  try {
    const result = await pool.query(
      `SELECT
         b.blackout_id,
         b.room_id,
         TO_CHAR(b.start_date, 'YYYY-MM-DD') AS start_date,
         TO_CHAR(b.end_date, 'YYYY-MM-DD') AS end_date,
         TO_CHAR(b.start_time, 'HH24:MI') AS start_time,
         TO_CHAR(b.end_time, 'HH24:MI') AS end_time,
         b.reason,
         b.created_at,
         TRIM(CONCAT(u.first_name, ' ', u.last_name)) AS created_by_name
       FROM public.room_blackouts b
       LEFT JOIN public.users u ON u.user_id = b.created_by
       WHERE b.room_id = $1
       ORDER BY b.start_date ASC, b.start_time ASC`,
      [roomId]
    );

    return res.json({ blackouts: result.rows });
  } catch (error) {
    return handleErrorResponse(error, res, "Failed to load room blackouts");
  }
};

// Helper validators for dates and times
function isValidDateString(val) {
  if (typeof val !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(val)) return false;
  const d = new Date(`${val}T00:00:00.000Z`);
  return !Number.isNaN(d.getTime());
}

function isValidTimeString(val) {
  return typeof val === "string" && /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(val);
}

// POST /api/rooms/:id/blackouts (Admin only)
const createRoomBlackout = async (req, res) => {
  const roomId = Number(req.params.id);
  if (!Number.isInteger(roomId) || roomId < 1) {
    return res.status(400).json({ error: "Invalid room ID" });
  }

  const { start_date, end_date, start_time = "00:00:00", end_time = "23:59:59", reason } = req.body || {};

  if (!isValidDateString(start_date) || !isValidDateString(end_date)) {
    return res.status(400).json({ error: "start_date and end_date must be valid YYYY-MM-DD dates." });
  }

  if (!isValidTimeString(start_time) || !isValidTimeString(end_time)) {
    return res.status(400).json({ error: "start_time and end_time must be valid 24-hour time strings (HH:MM or HH:MM:SS)." });
  }

  if (start_date > end_date) {
    return res.status(400).json({ error: "end_date must be on or after start_date." });
  }

  if (start_date === end_date && start_time >= end_time) {
    return res.status(400).json({ error: "end_time must be later than start_time for a same-day blackout." });
  }

  if (!reason || typeof reason !== "string" || !reason.trim()) {
    return res.status(400).json({ error: "A reason is required for a room blackout schedule." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const roomCheck = await client.query("SELECT room_id, room_name, status FROM public.rooms WHERE room_id = $1", [roomId]);
    if (roomCheck.rowCount === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Room not found." });
    }

    if (roomCheck.rows[0].status === "INACTIVE") {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Cannot schedule a blackout for an inactive room." });
    }

    // Check for conflicting overlapping blackouts on the same room
    const conflictCheck = await client.query(
      `SELECT blackout_id, reason
       FROM public.room_blackouts
       WHERE room_id = $1
         AND start_date <= $3::date
         AND end_date >= $2::date
         AND start_time < $5::time
         AND end_time > $4::time
       LIMIT 1`,
      [roomId, start_date, end_date, start_time, end_time]
    );

    if (conflictCheck.rowCount > 0) {
      await client.query("ROLLBACK");
      return res.status(409).json({
        error: `A conflicting room blackout schedule already exists for this time range (${conflictCheck.rows[0].reason}).`,
      });
    }

    const result = await client.query(
      `INSERT INTO public.room_blackouts
         (room_id, start_date, end_date, start_time, end_time, reason, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING blackout_id, room_id,
                 TO_CHAR(start_date, 'YYYY-MM-DD') AS start_date,
                 TO_CHAR(end_date, 'YYYY-MM-DD') AS end_date,
                 TO_CHAR(start_time, 'HH24:MI') AS start_time,
                 TO_CHAR(end_time, 'HH24:MI') AS end_time,
                 reason, created_at`,
      [
        roomId,
        start_date,
        end_date,
        start_time,
        end_time,
        reason.trim(),
        req.session?.user?.userId || null,
      ]
    );

    // Atomically write audit record in the same transaction
    await client.query(
      `INSERT INTO public.admin_audit_logs (user_id, action_type, entity_type, entity_id, details, ip_address)
       VALUES ($1, 'ROOM_BLACKOUT_CREATE', 'ROOM', $2, $3, $4)`,
      [
        req.session?.user?.userId || null,
        String(roomId),
        JSON.stringify(result.rows[0]),
        req.ip || null,
      ]
    );

    await client.query("COMMIT");

    return res.status(201).json({
      message: "Room blackout schedule created successfully.",
      blackout: result.rows[0],
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    return handleErrorResponse(error, res, "Failed to create room blackout schedule");
  } finally {
    client.release();
  }
};

// DELETE /api/rooms/blackouts/:blackoutId (Admin only)
const deleteRoomBlackout = async (req, res) => {
  const blackoutId = Number(req.params.blackoutId);
  if (!Number.isInteger(blackoutId) || blackoutId < 1) {
    return res.status(400).json({ error: "Invalid blackout ID" });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const delRes = await client.query(
      "DELETE FROM public.room_blackouts WHERE blackout_id = $1 RETURNING room_id, reason",
      [blackoutId]
    );

    if (delRes.rowCount === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Room blackout schedule not found." });
    }

    // Atomically write audit log
    await client.query(
      `INSERT INTO public.admin_audit_logs (user_id, action_type, entity_type, entity_id, details, ip_address)
       VALUES ($1, 'ROOM_BLACKOUT_DELETE', 'ROOM_BLACKOUT', $2, $3, $4)`,
      [
        req.session?.user?.userId || null,
        String(blackoutId),
        JSON.stringify(delRes.rows[0]),
        req.ip || null,
      ]
    );

    await client.query("COMMIT");

    return res.json({ message: "Room blackout schedule removed successfully." });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    return handleErrorResponse(error, res, "Failed to delete room blackout schedule");
  } finally {
    client.release();
  }
};

module.exports = {
  getRooms,
  createRoom,
  updateRoomStatus,
  updateRoom,
  getRoomBlackouts,
  createRoomBlackout,
  deleteRoomBlackout,
};