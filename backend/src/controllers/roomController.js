const pool = require("../../db");
const { handleErrorResponse } = require("../middleware/dbErrorMapper");
const { logEntityChange } = require("../services/entityChangeLogService");

/**
 * GET /api/rooms
 * Returns all active rooms (excluding soft-deleted unless explicitly requested by admin).
 * Supports filtering by college_id, shared_only, and amenity.
 */
const getRooms = async (req, res) => {
  const { college_id, shared_only, amenity, include_deleted } = req.query || {};

  try {
    const conditions = [];
    const values = [];

    // Filter soft deleted rooms unless authorized admin explicitly requests them
    const canSeeDeleted = req.session?.user && ["ADMIN", "SUPER_ADMIN"].includes(req.session.user.role);
    if (!canSeeDeleted || include_deleted !== "true") {
      conditions.push("COALESCE(rd.is_deleted, FALSE) = FALSE");
    }

    if (shared_only === "true") {
      conditions.push("(COALESCE(rd.is_shared, FALSE) = TRUE OR rd.college_id IS NULL)");
    } else if (college_id !== undefined) {
      if (college_id === "null" || college_id === "") {
        conditions.push("rd.college_id IS NULL");
      } else {
        const parsedCollegeId = Number(college_id);
        if (Number.isInteger(parsedCollegeId)) {
          values.push(parsedCollegeId);
          conditions.push(`rd.college_id = $${values.length}`);
        }
      }
    }

    if (amenity && typeof amenity === "string" && amenity.trim()) {
      values.push(JSON.stringify([amenity.trim().toUpperCase()]));
      conditions.push(`COALESCE(rd.amenities, '[]'::jsonb) @> $${values.length}::jsonb`);
    }

    // Student & Faculty room scoping / priority:
    // - Students see ONLY their assigned college's rooms + Shared Venues (own college prioritized first).
    // - Faculty see all rooms, ordered with their own college first, then shared venues, then other colleges.
    const sessionUser = req.session?.user;
    const userCollegeId = sessionUser?.collegeId ? Number(sessionUser.collegeId) : null;
    let orderByClause = "ORDER BY r.room_id ASC";

    if (
      sessionUser?.role === "STUDENT" &&
      Number.isInteger(userCollegeId) &&
      shared_only !== "true" &&
      college_id === undefined
    ) {
      values.push(userCollegeId);
      const colParam = `$${values.length}`;
      conditions.push(
        `(rd.college_id = ${colParam} OR COALESCE(rd.is_shared, FALSE) = TRUE OR rd.college_id IS NULL)`
      );
      orderByClause = `ORDER BY
        CASE
          WHEN rd.college_id = ${colParam} AND COALESCE(rd.is_shared, FALSE) = FALSE THEN 0
          WHEN rd.college_id = ${colParam} THEN 1
          ELSE 2
        END ASC,
        r.room_id ASC`;
    } else if (
      sessionUser?.role === "FACULTY" &&
      Number.isInteger(userCollegeId) &&
      shared_only !== "true" &&
      college_id === undefined
    ) {
      values.push(userCollegeId);
      const colParam = `$${values.length}`;
      orderByClause = `ORDER BY
        CASE
          WHEN rd.college_id = ${colParam} THEN 0
          WHEN COALESCE(rd.is_shared, FALSE) = TRUE OR rd.college_id IS NULL THEN 1
          ELSE 2
        END ASC,
        r.room_id ASC`;
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

    const query = `
      SELECT
        r.room_id,
        r.room_name,
        r.room_type,
        r.capacity,
        r.location,
        r.status,
        COALESCE(rd.occupancy_status, CASE WHEN r.status = 'ACTIVE' THEN 'AVAILABLE' ELSE r.status END) AS room_status,
        COALESCE(rk.status, 'AVAILABLE') AS key_status,
        rk.key_code,
        rd.created_at,
        rd.college_id,
        c.college_name,
        c.college_code,
        COALESCE(rd.is_shared, rd.college_id IS NULL) AS is_shared,
        COALESCE(rd.amenities, '[]'::jsonb) AS amenities,
        COALESCE(rd.is_deleted, FALSE) AS is_deleted
      FROM public.rooms r
      LEFT JOIN public.room_details rd ON rd.room_id = r.room_id
      LEFT JOIN public.colleges c ON c.college_id = rd.college_id
      LEFT JOIN public.room_keys rk ON rk.room_id = r.room_id
      ${whereClause}
      ${orderByClause}
    `;

    const result = await pool.query(query, values);

    return res.json(result.rows);
  } catch (error) {
    console.error("Error fetching rooms:", error);
    return res.status(500).json({
      error: "Failed to fetch rooms",
    });
  }
};

/**
 * POST /api/rooms
 * Creates a new room. College Admins are scoped to their college; Super Admin can create
 * college rooms or campus-wide shared venues (college_id = null).
 */
const createRoom = async (req, res) => {
  if (!req.session?.user) {
    return res.status(401).json({
      error: "Authentication required",
    });
  }

  const userRole = req.session.user.role;
  if (!["ADMIN", "SUPER_ADMIN"].includes(userRole)) {
    return res.status(403).json({
      error: "Admin access required",
    });
  }

  const {
    room_name,
    room_type = "GENERAL",
    capacity,
    location,
    status = "ACTIVE",
    college_id,
    amenities = [],
    is_shared,
  } = req.body || {};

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
  if (typeof status !== "string" || !allowedStatuses.includes(status)) {
    return res.status(400).json({
      error: "Status must be ACTIVE, MAINTENANCE, or INACTIVE",
    });
  }

  // College scoping resolution
  let assignedCollegeId = null;
  if (userRole === "ADMIN") {
    // Look up College Admin's assigned college if not already stored on session
    let adminCollegeId = req.session.user.collegeId;
    if (adminCollegeId === undefined) {
      const caRes = await pool.query(
        `SELECT college_id FROM public.college_admins WHERE user_id = $1`,
        [req.session.user.userId]
      );
      adminCollegeId = caRes.rows[0]?.college_id || null;
      req.session.user.collegeId = adminCollegeId;
    }

    if (college_id !== undefined && college_id !== null && Number(college_id) !== adminCollegeId) {
      return res.status(403).json({
        error: "College Admins can only create rooms for their assigned college",
      });
    }
    assignedCollegeId = adminCollegeId;
  } else if (userRole === "SUPER_ADMIN") {
    // Super Admin can specify any college_id or leave null for Shared Campus Venue
    if (college_id !== undefined && college_id !== null && college_id !== "") {
      const parsed = Number(college_id);
      if (Number.isInteger(parsed) && parsed > 0) {
        assignedCollegeId = parsed;
      }
    }
  }

  // Normalize amenities array
  const sanitizedAmenities = Array.isArray(amenities)
    ? amenities.filter((a) => typeof a === "string" && a.trim()).map((a) => a.trim().toUpperCase())
    : [];

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const result = await client.query(
      `INSERT INTO public.rooms (room_name, room_type, capacity, location, status)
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

    // Persist college affiliation, shared flag, and amenities in room_details
    const isSharedVenue =
      assignedCollegeId === null
        ? true
        : userRole === "SUPER_ADMIN"
          ? Boolean(is_shared)
          : false;

    await client.query(
      `INSERT INTO public.room_details (room_id, college_id, amenities, is_deleted, occupancy_status, is_shared)
       VALUES ($1, $2, $3, FALSE, 'AVAILABLE', $4)
       ON CONFLICT (room_id) DO UPDATE
       SET college_id = $2, amenities = $3, is_deleted = FALSE, is_shared = $4`,
      [createdRoom.room_id, assignedCollegeId, JSON.stringify(sanitizedAmenities), isSharedVenue]
    );

    // Initialize key tracking for newly created room
    const safeKeyCode = `KEY-${createdRoom.room_id}-${createdRoom.room_name.replace(/[^a-zA-Z0-9]/g, "").toUpperCase()}`;
    await client.query(
      `INSERT INTO public.room_keys (room_id, key_code, status)
       VALUES ($1, $2, 'AVAILABLE')
       ON CONFLICT (key_code) DO NOTHING`,
      [createdRoom.room_id, safeKeyCode]
    );

    // Atomically write admin audit log
    await client.query(
      `INSERT INTO public.admin_audit_logs (user_id, action_type, entity_type, entity_id, details, ip_address, user_agent)
       VALUES ($1, 'ROOM_CREATE', 'ROOM', $2, $3, $4, $5)`,
      [
        req.session?.user?.userId || null,
        String(createdRoom.room_id),
        JSON.stringify({
          room_name: createdRoom.room_name,
          capacity: createdRoom.capacity,
          location: createdRoom.location,
          college_id: assignedCollegeId,
          amenities: sanitizedAmenities,
        }),
        req.ip || null,
        req.headers["user-agent"] || null,
      ]
    );

    // Universal change log
    await logEntityChange({
      client,
      tableName: "rooms",
      recordId: createdRoom.room_id,
      action: "INSERT",
      changedBy: req.session?.user?.userId || null,
      oldData: null,
      newData: { ...createdRoom, college_id: assignedCollegeId, amenities: sanitizedAmenities },
      ipAddress: req.ip || null,
    });

    await client.query("COMMIT");

    return res.status(201).json({
      ...createdRoom,
      college_id: assignedCollegeId,
      amenities: sanitizedAmenities,
      is_deleted: false,
    });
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

/**
 * PATCH /api/rooms/:id/status
 */
const updateRoomStatus = async (req, res) => {
  if (!req.session?.user) {
    return res.status(401).json({
      error: "Authentication required",
    });
  }

  const userRole = req.session.user.role;
  if (!["ADMIN", "SUPER_ADMIN"].includes(userRole)) {
    return res.status(403).json({
      error: "Admin access required",
    });
  }

  const { status } = req.body || {};
  const allowedStatuses = ["ACTIVE", "MAINTENANCE", "INACTIVE"];

  if (!allowedStatuses.includes(status)) {
    return res.status(400).json({
      error: "Status must be ACTIVE, MAINTENANCE, or INACTIVE",
    });
  }

  const roomId = Number(req.params.id);
  if (!Number.isInteger(roomId) || roomId < 1) {
    return res.status(400).json({ error: "Invalid room ID" });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // Scoping check for College Admin
    if (userRole === "ADMIN") {
      const roomScopeRes = await client.query(
        `SELECT rd.college_id FROM public.room_details rd WHERE rd.room_id = $1`,
        [roomId]
      );
      const roomCollegeId = roomScopeRes.rows[0]?.college_id;
      if (roomCollegeId !== null && roomCollegeId !== undefined && roomCollegeId !== req.session.user.collegeId) {
        await client.query("ROLLBACK");
        return res.status(403).json({
          error: "You are only authorized to manage rooms for your assigned college",
        });
      }
    }

    const result = await client.query(
      `UPDATE public.rooms
       SET status = $1
       WHERE room_id = $2
       RETURNING *`,
      [status, roomId]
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
        String(roomId),
        JSON.stringify({ new_status: status }),
        req.ip || null,
        req.headers["user-agent"] || null,
      ]
    );

    await logEntityChange({
      client,
      tableName: "rooms",
      recordId: roomId,
      action: "UPDATE",
      changedBy: req.session?.user?.userId || null,
      oldData: { status: result.rows[0].status },
      newData: { status },
      ipAddress: req.ip || null,
    });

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

/**
 * PATCH /api/rooms/:id
 * Updates room details, amenities, or college scoping.
 */
const updateRoom = async (req, res) => {
  if (!req.session?.user) return res.status(401).json({ error: "Authentication required" });
  const userRole = req.session.user.role;
  if (!["ADMIN", "SUPER_ADMIN"].includes(userRole)) return res.status(403).json({ error: "Admin access required" });

  const roomId = Number(req.params.id);
  if (!Number.isInteger(roomId) || roomId < 1) {
    return res.status(400).json({ error: "Invalid room ID" });
  }

  const { room_name, room_type, location, capacity, status, amenities, college_id, is_shared } = req.body || {};
  const allowedStatuses = ["ACTIVE", "MAINTENANCE", "INACTIVE"];

  if (
    typeof room_name !== "string" || !room_name.trim() || room_name.trim().length > 100 ||
    typeof room_type !== "string" || !room_type.trim() || room_type.trim().length > 50 ||
    typeof location !== "string" || !location.trim() || location.trim().length > 100 ||
    !Number.isSafeInteger(Number(capacity)) || Number(capacity) <= 0 ||
    !allowedStatuses.includes(status)
  ) {
    return res.status(400).json({ error: "Invalid room details" });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // Fetch existing room and room_details
    const existingRes = await client.query(
      `SELECT r.*, rd.college_id, rd.amenities, COALESCE(rd.is_shared, rd.college_id IS NULL) AS is_shared
       FROM public.rooms r
       LEFT JOIN public.room_details rd ON rd.room_id = r.room_id
       WHERE r.room_id = $1
       FOR UPDATE OF r`,
      [roomId]
    );

    if (existingRes.rowCount === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Room not found" });
    }

    const oldData = existingRes.rows[0];

    // Scoping check for College Admin
    if (userRole === "ADMIN") {
      if (oldData.college_id !== null && oldData.college_id !== undefined && oldData.college_id !== req.session.user.collegeId) {
        await client.query("ROLLBACK");
        return res.status(403).json({
          error: "You are only authorized to manage rooms for your assigned college",
        });
      }
    }

    const result = await client.query(
      `UPDATE public.rooms
       SET room_name = $1, room_type = $2, location = $3, capacity = $4, status = $5
       WHERE room_id = $6
       RETURNING *`,
      [room_name.trim(), room_type.trim().toUpperCase(), location.trim(), Number(capacity), status, roomId],
    );

    // Update amenities and college_id in room_details if provided
    let newCollegeId = oldData.college_id;
    if (userRole === "SUPER_ADMIN" && college_id !== undefined) {
      newCollegeId = college_id === null || college_id === "" ? null : Number(college_id);
    }

    let newAmenities = oldData.amenities;
    if (amenities !== undefined) {
      newAmenities = Array.isArray(amenities)
        ? amenities.filter((a) => typeof a === "string" && a.trim()).map((a) => a.trim().toUpperCase())
        : [];
    }

    let newIsShared = newCollegeId === null ? true : Boolean(oldData.is_shared);
    if (userRole === "SUPER_ADMIN" && is_shared !== undefined) {
      newIsShared = newCollegeId === null ? true : Boolean(is_shared);
    }

    await client.query(
      `INSERT INTO public.room_details (room_id, college_id, amenities, is_deleted, is_shared)
       VALUES ($1, $2, $3, FALSE, $4)
       ON CONFLICT (room_id) DO UPDATE
       SET college_id = $2, amenities = $3, is_shared = $4`,
      [roomId, newCollegeId, JSON.stringify(newAmenities || []), newIsShared]
    );

    await client.query(
      `INSERT INTO public.admin_audit_logs (user_id, action_type, entity_type, entity_id, details, ip_address, user_agent)
       VALUES ($1, 'ROOM_UPDATE', 'ROOM', $2, $3, $4, $5)`,
      [
        req.session?.user?.userId || null,
        String(roomId),
        JSON.stringify({
          room_name: room_name.trim(),
          room_type: room_type.trim().toUpperCase(),
          location: location.trim(),
          capacity: Number(capacity),
          status,
          college_id: newCollegeId,
          amenities: newAmenities,
        }),
        req.ip || null,
        req.headers["user-agent"] || null,
      ]
    );

    await logEntityChange({
      client,
      tableName: "rooms",
      recordId: roomId,
      action: "UPDATE",
      changedBy: req.session?.user?.userId || null,
      oldData,
      newData: { ...result.rows[0], college_id: newCollegeId, amenities: newAmenities },
      ipAddress: req.ip || null,
    });

    await client.query("COMMIT");

    return res.json({
      ...result.rows[0],
      college_id: newCollegeId,
      amenities: newAmenities,
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("Error updating room:", error);
    return res.status(500).json({ error: "Failed to update room" });
  } finally {
    client.release();
  }
};

/**
 * DELETE /api/rooms/:id
 * Soft deletes a room. Preserves reservation records and audit integrity.
 */
const deleteRoom = async (req, res) => {
  if (!req.session?.user) return res.status(401).json({ error: "Authentication required" });
  const userRole = req.session.user.role;
  if (!["ADMIN", "SUPER_ADMIN"].includes(userRole)) return res.status(403).json({ error: "Admin access required" });

  const roomId = Number(req.params.id);
  if (!Number.isInteger(roomId) || roomId < 1) {
    return res.status(400).json({ error: "Invalid room ID" });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const existingRes = await client.query(
      `SELECT r.*, rd.college_id, rd.is_deleted
       FROM public.rooms r
       LEFT JOIN public.room_details rd ON rd.room_id = r.room_id
       WHERE r.room_id = $1`,
      [roomId]
    );

    if (existingRes.rowCount === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Room not found" });
    }

    const oldData = existingRes.rows[0];

    // Scoping check for College Admin
    if (userRole === "ADMIN") {
      if (oldData.college_id !== null && oldData.college_id !== undefined && oldData.college_id !== req.session.user.collegeId) {
        await client.query("ROLLBACK");
        return res.status(403).json({
          error: "You are only authorized to delete rooms for your assigned college",
        });
      }
    }

    // Soft delete in room_details
    await client.query(
      `INSERT INTO public.room_details (room_id, is_deleted, deleted_at)
       VALUES ($1, TRUE, CURRENT_TIMESTAMP)
       ON CONFLICT (room_id) DO UPDATE
       SET is_deleted = TRUE, deleted_at = CURRENT_TIMESTAMP`,
      [roomId]
    );

    // Also update rooms status to INACTIVE for safety
    await client.query(
      `UPDATE public.rooms SET status = 'INACTIVE' WHERE room_id = $1`,
      [roomId]
    );

    await logEntityChange({
      client,
      tableName: "rooms",
      recordId: roomId,
      action: "DELETE",
      changedBy: req.session?.user?.userId || null,
      oldData,
      newData: { is_deleted: true, deleted_at: new Date().toISOString() },
      ipAddress: req.ip || null,
    });

    await client.query("COMMIT");

    return res.json({
      message: "Room soft-deleted successfully",
      room_id: roomId,
      is_deleted: true,
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("Error soft-deleting room:", error);
    return res.status(500).json({ error: "Failed to delete room" });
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

    const roomCheck = await client.query(
      `SELECT r.room_id, r.room_name, r.status, rd.college_id
       FROM public.rooms r
       LEFT JOIN public.room_details rd ON rd.room_id = r.room_id
       WHERE r.room_id = $1`,
      [roomId]
    );

    if (roomCheck.rowCount === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Room not found." });
    }

    if (roomCheck.rows[0].status === "INACTIVE") {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Cannot schedule a blackout for an inactive room." });
    }

    // Scoping check for College Admin
    if (req.session?.user?.role === "ADMIN") {
      const roomCollegeId = roomCheck.rows[0]?.college_id;
      if (roomCollegeId !== null && roomCollegeId !== undefined && roomCollegeId !== req.session.user.collegeId) {
        await client.query("ROLLBACK");
        return res.status(403).json({
          error: "You are only authorized to manage blackouts for your assigned college",
        });
      }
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
  deleteRoom,
  getRoomBlackouts,
  createRoomBlackout,
  deleteRoomBlackout,
};
