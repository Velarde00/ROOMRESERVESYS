const crypto = require("crypto");
const pool = require("../../db");
const { createNotification } = require("../services/notificationService");
const { handleErrorResponse } = require("../middleware/dbErrorMapper");

/**
 * Ensures a reservation has a reservation_lifecycle record and valid QR token.
 */
async function ensureReservationLifecycle(clientOrPool, reservationId) {
  const existing = await clientOrPool.query(
    `SELECT reservation_id, reservation_status, actual_checkin_time,
            actual_checkout_time, qr_token, checkin_grace_minutes, no_show_recorded_at
     FROM public.reservation_lifecycle
     WHERE reservation_id = $1`,
    [reservationId]
  );

  if (existing.rowCount > 0) {
    return existing.rows[0];
  }

  const qrToken = crypto.randomBytes(24).toString("hex");
  const insertRes = await clientOrPool.query(
    `INSERT INTO public.reservation_lifecycle
       (reservation_id, reservation_status, qr_token, checkin_grace_minutes)
     VALUES ($1, 'APPROVED', $2, 15)
     ON CONFLICT (reservation_id) DO UPDATE SET qr_token = COALESCE(public.reservation_lifecycle.qr_token, EXCLUDED.qr_token)
     RETURNING reservation_id, reservation_status, actual_checkin_time,
               actual_checkout_time, qr_token, checkin_grace_minutes, no_show_recorded_at`,
    [reservationId, qrToken]
  );

  return insertRes.rows[0];
}

/**
 * GET /api/reservations/:id/qr
 * Generates or retrieves the QR token and check-in/out URLs for an approved reservation.
 */
async function getReservationQR(req, res) {
  const user = req.session?.user;
  if (!user) {
    return res.status(401).json({ error: "Authentication required" });
  }

  const reservationId = Number(req.params.id);
  if (!Number.isInteger(reservationId) || reservationId < 1) {
    return res.status(400).json({ error: "Invalid reservation ID" });
  }

  const sessionUserId = user.userId || user.user_id || user.id;

  try {
    const resResult = await pool.query(
      `SELECT
         r.reservation_id,
         r.user_id,
         r.room_id,
         r.status AS legacy_status,
         TO_CHAR(r.reservation_date, 'YYYY-MM-DD') AS reservation_date,
         r.start_time,
         r.end_time,
         rm.room_name,
         rm.location,
         COALESCE(rd.occupancy_status, 'AVAILABLE') AS room_status,
         rk.key_code,
         COALESCE(rk.status, 'AVAILABLE') AS key_status,
         rl.reservation_status,
         rl.qr_token,
         rl.checkin_grace_minutes,
         rl.actual_checkin_time,
         rl.actual_checkout_time
       FROM public.reservations r
       JOIN public.rooms rm ON rm.room_id = r.room_id
       LEFT JOIN public.room_details rd ON rd.room_id = rm.room_id
       LEFT JOIN public.room_keys rk ON rk.room_id = rm.room_id
       LEFT JOIN public.reservation_lifecycle rl ON rl.reservation_id = r.reservation_id
       WHERE r.reservation_id = $1`,
      [reservationId]
    );

    if (resResult.rowCount === 0) {
      return res.status(404).json({ error: "Reservation not found" });
    }

    const row = resResult.rows[0];

    // Must be owner or admin
    if (!["ADMIN", "SUPER_ADMIN"].includes(user.role) && Number(row.user_id) !== Number(sessionUserId)) {
      return res.status(403).json({ error: "Access denied. You can only view QR codes for your own reservations." });
    }

    let qrToken = row.qr_token;
    if (!qrToken) {
      const lifecycle = await ensureReservationLifecycle(pool, reservationId);
      qrToken = lifecycle.qr_token;
    }

    const effectiveStatus = ["CANCELLED", "REJECTED"].includes(row.legacy_status)
      ? row.legacy_status
      : row.reservation_status || row.legacy_status;

    return res.json({
      reservation_id: row.reservation_id,
      qr_token: qrToken,
      reservation_status: effectiveStatus,
      room_id: row.room_id,
      room_name: row.room_name,
      location: row.location,
      room_status: row.room_status,
      key_code: row.key_code,
      key_status: row.key_status,
      reservation_date: row.reservation_date,
      start_time: row.start_time,
      end_time: row.end_time,
      actual_checkin_time: row.actual_checkin_time,
      actual_checkout_time: row.actual_checkout_time,
      checkin_grace_minutes: row.checkin_grace_minutes || 15,
      checkin_url: `/api/reservations/${reservationId}/checkin`,
      checkout_url: `/api/reservations/${reservationId}/checkout`,
    });
  } catch (error) {
    console.error("Get reservation QR error:", error);
    return res.status(500).json({ error: "Failed to generate QR data" });
  }
}

/**
 * POST /api/reservations/:id/checkin (and /api/qr/checkin)
 * QR Check-In / Key Pick-Up
 */
async function checkInWithQR(req, res) {
  const user = req.session?.user;
  if (!user) {
    return res.status(401).json({ error: "Authentication required" });
  }

  const reservationId = req.params.id ? Number(req.params.id) : Number(req.body.reservation_id);
  const qrToken = req.body?.qr_token || req.query?.qr_token;

  if (!Number.isInteger(reservationId) || reservationId < 1) {
    return res.status(400).json({ error: "Invalid reservation ID" });
  }

  if (!qrToken || typeof qrToken !== "string" || !qrToken.trim()) {
    return res.status(400).json({ error: "QR token is required for check-in" });
  }

  const sessionUserId = user.userId || user.user_id || user.id;
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const resResult = await client.query(
      `SELECT
         r.reservation_id,
         r.user_id,
         r.room_id,
         r.status AS legacy_status,
         TO_CHAR(r.reservation_date, 'YYYY-MM-DD') AS reservation_date,
         r.start_time,
         r.end_time,
         rm.room_name,
         rm.status AS room_base_status,
         COALESCE(rd.occupancy_status, 'AVAILABLE') AS occupancy_status,
         rk.key_id,
         rk.key_code,
         COALESCE(rk.status, 'AVAILABLE') AS key_status,
         rl.reservation_status,
         rl.qr_token,
         rl.checkin_grace_minutes,
         rl.actual_checkin_time,
         rl.actual_checkout_time
       FROM public.reservations r
       JOIN public.rooms rm ON rm.room_id = r.room_id
       LEFT JOIN public.room_details rd ON rd.room_id = rm.room_id
       LEFT JOIN public.room_keys rk ON rk.room_id = rm.room_id
       LEFT JOIN public.reservation_lifecycle rl ON rl.reservation_id = r.reservation_id
       WHERE r.reservation_id = $1
       FOR UPDATE OF r`,
      [reservationId]
    );

    if (resResult.rowCount === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Reservation not found" });
    }

    const row = resResult.rows[0];

    // 1. Identity Verification: Reject scans from other users
    if (Number(row.user_id) !== Number(sessionUserId)) {
      await client.query(
        `INSERT INTO public.qr_scan_logs
           (reservation_id, user_id, scan_type, qr_token, is_successful, failure_reason, ip_address, user_agent)
         VALUES ($1, $2, 'CHECK_IN', $3, FALSE, 'Ownership mismatch: unauthorized user scan', $4, $5)`,
        [reservationId, sessionUserId, qrToken.trim(), req.ip || null, req.headers["user-agent"] || null]
      );
      await client.query("COMMIT");
      return res.status(403).json({
        error: "Access denied. Only the user who booked this reservation may check in.",
      });
    }

    // 2. Ensure lifecycle record exists and check QR token
    let expectedToken = row.qr_token;
    if (!expectedToken) {
      const lc = await ensureReservationLifecycle(client, reservationId);
      expectedToken = lc.qr_token;
    }

    if (expectedToken !== qrToken.trim()) {
      await client.query(
        `INSERT INTO public.qr_scan_logs
           (reservation_id, user_id, scan_type, qr_token, is_successful, failure_reason, ip_address, user_agent)
         VALUES ($1, $2, 'CHECK_IN', $3, FALSE, 'Invalid QR token', $4, $5)`,
        [reservationId, sessionUserId, qrToken.trim(), req.ip || null, req.headers["user-agent"] || null]
      );
      await client.query("COMMIT");
      return res.status(400).json({ error: "Invalid QR code token" });
    }

    const effectiveStatus = ["CANCELLED", "REJECTED"].includes(row.legacy_status)
      ? row.legacy_status
      : row.reservation_status || row.legacy_status;

    // 3. Status checks
    if (effectiveStatus === "CHECKED_IN") {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Reservation is already checked in" });
    }
    if (["CHECKED_OUT", "DONE"].includes(effectiveStatus)) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Reservation has already concluded" });
    }
    if (effectiveStatus === "NO_SHOW") {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Reservation was marked as a no-show and cannot be checked in" });
    }
    if (effectiveStatus === "CANCELLED") {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Cannot check in to a cancelled reservation" });
    }
    if (effectiveStatus !== "APPROVED") {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: `Reservation is not approved (current status: ${effectiveStatus})` });
    }

    // 4. Date and Time Check (always evaluated in campus local timezone, e.g. Asia/Manila)
    const appTimezone = process.env.APP_TIMEZONE || "Asia/Manila";
    const nowRes = await client.query(
      `SELECT
         (CURRENT_TIMESTAMP AT TIME ZONE $1)::date::text AS cur_date,
         (CURRENT_TIMESTAMP AT TIME ZONE $1)::time AS cur_time,
         CURRENT_TIMESTAMP AS now_ts`,
      [appTimezone]
    );
    const curDate = nowRes.rows[0].cur_date;
    const curTime = nowRes.rows[0].cur_time;
    const nowTs = nowRes.rows[0].now_ts;

    if (row.reservation_date !== curDate) {
      await client.query(
        `INSERT INTO public.qr_scan_logs
           (reservation_id, user_id, scan_type, qr_token, is_successful, failure_reason, ip_address, user_agent)
         VALUES ($1, $2, 'CHECK_IN', $3, FALSE, 'Date mismatch', $4, $5)`,
        [reservationId, sessionUserId, qrToken.trim(), req.ip || null, req.headers["user-agent"] || null]
      );
      await client.query("COMMIT");
      return res.status(400).json({
        error: `Check-in is only allowed on the scheduled reservation date (${row.reservation_date}). Today is ${curDate}.`,
      });
    }

    const graceMinutes = row.checkin_grace_minutes || 15;

    // Check if check-in is past grace period (NO_SHOW)
    const timeCheckRes = await client.query(
      `SELECT
         ($1::time - INTERVAL '30 minutes') <= $2::time AS is_open,
         $2::time <= ($1::time + ($3 || ' minutes')::interval) AS is_within_grace,
         $2::time > ($1::time + ($3 || ' minutes')::interval) AS is_expired`,
      [row.start_time, curTime, graceMinutes]
    );

    const { is_open, is_within_grace, is_expired } = timeCheckRes.rows[0];

    if (!is_open) {
      await client.query("ROLLBACK");
      return res.status(400).json({
        error: `Check-in is not yet open. Opens 30 minutes before start time (${row.start_time}).`,
      });
    }

    if (is_expired) {
      // Mark as NO_SHOW automatically
      await client.query(
        `UPDATE public.reservation_lifecycle
         SET reservation_status = 'NO_SHOW',
             no_show_recorded_at = CURRENT_TIMESTAMP,
             updated_at = CURRENT_TIMESTAMP
         WHERE reservation_id = $1`,
        [reservationId]
      );
      await client.query(
        `UPDATE public.reservations SET status = 'DONE' WHERE reservation_id = $1`,
        [reservationId]
      );
      await client.query(
        `INSERT INTO public.qr_scan_logs
           (reservation_id, user_id, scan_type, qr_token, is_successful, failure_reason, ip_address, user_agent)
         VALUES ($1, $2, 'CHECK_IN', $3, FALSE, 'Check-in grace period expired: marked NO_SHOW', $4, $5)`,
        [reservationId, sessionUserId, qrToken.trim(), req.ip || null, req.headers["user-agent"] || null]
      );
      await client.query("COMMIT");
      return res.status(400).json({
        error: `Check-in grace period of ${graceMinutes} minutes has expired. This reservation has been marked as NO_SHOW.`,
      });
    }

    // 5. Update Reservation Lifecycle -> CHECKED_IN
    await client.query(
      `INSERT INTO public.reservation_lifecycle
         (reservation_id, reservation_status, actual_checkin_time, qr_token, updated_at)
       VALUES ($1, 'CHECKED_IN', CURRENT_TIMESTAMP, $2, CURRENT_TIMESTAMP)
       ON CONFLICT (reservation_id) DO UPDATE
       SET reservation_status = 'CHECKED_IN',
           actual_checkin_time = CURRENT_TIMESTAMP,
           updated_at = CURRENT_TIMESTAMP`,
      [reservationId, qrToken.trim()]
    );

    // 6. Update Key Status -> RELEASED
    await client.query(
      `UPDATE public.room_keys
       SET status = 'RELEASED',
           released_to = $1,
           released_at = CURRENT_TIMESTAMP,
           current_reservation_id = $2,
           is_late_return = FALSE,
           late_minutes = 0,
           updated_at = CURRENT_TIMESTAMP
       WHERE room_id = $3`,
      [sessionUserId, reservationId, row.room_id]
    );

    // 7. Update Room Occupancy Status -> IN_USE
    await client.query(
      `UPDATE public.room_details
       SET occupancy_status = 'IN_USE'
       WHERE room_id = $1`,
      [row.room_id]
    );

    // 8. Record successful scan in qr_scan_logs
    await client.query(
      `INSERT INTO public.qr_scan_logs
         (reservation_id, user_id, scan_type, qr_token, is_successful, ip_address, user_agent)
       VALUES ($1, $2, 'CHECK_IN', $3, TRUE, $4, $5)`,
      [reservationId, sessionUserId, qrToken.trim(), req.ip || null, req.headers["user-agent"] || null]
    );

    // 9. Audit log and notification
    await client.query(
      `INSERT INTO public.admin_audit_logs (user_id, action_type, entity_type, entity_id, details, ip_address)
       VALUES ($1, 'QR_CHECK_IN', 'RESERVATION', $2, $3, $4)`,
      [
        sessionUserId,
        String(reservationId),
        JSON.stringify({ room_id: row.room_id, room_name: row.room_name, key_code: row.key_code }),
        req.ip || null,
      ]
    );

    await createNotification(client, {
      userId: sessionUserId,
      title: "Key Picked Up & Checked In",
      message: `Checked in to ${row.room_name}. Key ${row.key_code || "assigned"} released.`,
      link: "/my-reservations",
    });

    await client.query("COMMIT");

    return res.status(200).json({
      message: "Check-in successful. Key released and room is now in use.",
      reservation_id: reservationId,
      reservation_status: "CHECKED_IN",
      key_status: "RELEASED",
      room_status: "IN_USE",
      actual_checkin_time: nowTs,
      scheduled_start_time: row.start_time,
      scheduled_end_time: row.end_time,
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("Check-in error:", error);
    return res.status(500).json({ error: "Failed to process check-in" });
  } finally {
    client.release();
  }
}

/**
 * POST /api/reservations/:id/checkout (and /api/qr/checkout)
 * QR Check-Out / Key Return (Supports Early Check-Out & Late Key-Return Tracking)
 */
async function checkOutWithQR(req, res) {
  const user = req.session?.user;
  if (!user) {
    return res.status(401).json({ error: "Authentication required" });
  }

  const reservationId = req.params.id ? Number(req.params.id) : Number(req.body.reservation_id);
  const qrToken = req.body?.qr_token || req.query?.qr_token;

  if (!Number.isInteger(reservationId) || reservationId < 1) {
    return res.status(400).json({ error: "Invalid reservation ID" });
  }

  if (!qrToken || typeof qrToken !== "string" || !qrToken.trim()) {
    return res.status(400).json({ error: "QR token is required for check-out" });
  }

  const sessionUserId = user.userId || user.user_id || user.id;
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const resResult = await client.query(
      `SELECT
         r.reservation_id,
         r.user_id,
         r.room_id,
         r.status AS legacy_status,
         TO_CHAR(r.reservation_date, 'YYYY-MM-DD') AS reservation_date,
         r.start_time,
         r.end_time,
         rm.room_name,
         rm.status AS room_base_status,
         COALESCE(rd.occupancy_status, 'AVAILABLE') AS occupancy_status,
         rk.key_id,
         rk.key_code,
         COALESCE(rk.status, 'AVAILABLE') AS key_status,
         rl.reservation_status,
         rl.qr_token,
         rl.actual_checkin_time,
         rl.actual_checkout_time,
         (r.reservation_date + r.end_time) AS scheduled_end_timestamp
       FROM public.reservations r
       JOIN public.rooms rm ON rm.room_id = r.room_id
       LEFT JOIN public.room_details rd ON rd.room_id = rm.room_id
       LEFT JOIN public.room_keys rk ON rk.room_id = rm.room_id
       LEFT JOIN public.reservation_lifecycle rl ON rl.reservation_id = r.reservation_id
       WHERE r.reservation_id = $1
       FOR UPDATE OF r`,
      [reservationId]
    );

    if (resResult.rowCount === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Reservation not found" });
    }

    const row = resResult.rows[0];

    // 1. Identity Verification: Reject scans from non-owners
    if (Number(row.user_id) !== Number(sessionUserId)) {
      await client.query(
        `INSERT INTO public.qr_scan_logs
           (reservation_id, user_id, scan_type, qr_token, is_successful, failure_reason, ip_address, user_agent)
         VALUES ($1, $2, 'CHECK_OUT', $3, FALSE, 'Ownership mismatch: unauthorized user scan', $4, $5)`,
        [reservationId, sessionUserId, qrToken.trim(), req.ip || null, req.headers["user-agent"] || null]
      );
      await client.query("COMMIT");
      return res.status(403).json({
        error: "Access denied. Only the user who made the reservation can check out and return the key.",
      });
    }

    // 2. Token verification
    if (row.qr_token && row.qr_token !== qrToken.trim()) {
      await client.query(
        `INSERT INTO public.qr_scan_logs
           (reservation_id, user_id, scan_type, qr_token, is_successful, failure_reason, ip_address, user_agent)
         VALUES ($1, $2, 'CHECK_OUT', $3, FALSE, 'Invalid QR token', $4, $5)`,
        [reservationId, sessionUserId, qrToken.trim(), req.ip || null, req.headers["user-agent"] || null]
      );
      await client.query("COMMIT");
      return res.status(400).json({ error: "Invalid QR code token" });
    }

    const effectiveStatus = ["CANCELLED", "REJECTED"].includes(row.legacy_status)
      ? row.legacy_status
      : row.reservation_status || row.legacy_status;

    // 3. Status checks: Reservation must currently be CHECKED_IN
    if (["CHECKED_OUT", "DONE"].includes(effectiveStatus)) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Reservation has already been checked out" });
    }

    if (effectiveStatus !== "CHECKED_IN") {
      await client.query("ROLLBACK");
      return res.status(400).json({
        error: `Cannot check out reservation with status ${effectiveStatus}. Only checked-in reservations can be checked out.`,
      });
    }

    // 4. Calculate Early / Late Checkout (evaluated in campus local timezone, e.g. Asia/Manila)
    const appTimezone = process.env.APP_TIMEZONE || "Asia/Manila";
    const nowRes = await client.query(`SELECT CURRENT_TIMESTAMP AS now_ts`);
    const nowTs = nowRes.rows[0].now_ts;

    const endCheckRes = await client.query(
      `SELECT
         (CURRENT_TIMESTAMP AT TIME ZONE $3) < ($1::date + $2::time) AS is_early,
         (CURRENT_TIMESTAMP AT TIME ZONE $3) > ($1::date + $2::time) AS is_late,
         GREATEST(0, ROUND(EXTRACT(EPOCH FROM ((CURRENT_TIMESTAMP AT TIME ZONE $3) - ($1::date + $2::time))) / 60))::int AS late_minutes`,
      [row.reservation_date, row.end_time, appTimezone]
    );

    const { is_early, is_late, late_minutes } = endCheckRes.rows[0];

    // 5. Update Reservation Lifecycle -> CHECKED_OUT
    // Keeps scheduled start_time and end_time untouched; records actual_checkout_time
    await client.query(
      `UPDATE public.reservation_lifecycle
       SET reservation_status = 'CHECKED_OUT',
           actual_checkout_time = CURRENT_TIMESTAMP,
           updated_at = CURRENT_TIMESTAMP
       WHERE reservation_id = $1`,
      [reservationId]
    );

    // Complete legacy reservation status
    await client.query(
      `UPDATE public.reservations
       SET status = 'DONE',
           updated_at = CURRENT_TIMESTAMP
       WHERE reservation_id = $1`,
      [reservationId]
    );

    // 6. Update Key Status -> RETURNED (and record late return flag if overdue)
    await client.query(
      `UPDATE public.room_keys
       SET status = 'RETURNED',
           returned_at = CURRENT_TIMESTAMP,
           current_reservation_id = NULL,
           is_late_return = $1,
           late_minutes = $2,
           updated_at = CURRENT_TIMESTAMP
       WHERE room_id = $3`,
      [is_late, late_minutes, row.room_id]
    );

    // 7. Check if room is under maintenance / blackout before setting AVAILABLE
    const blackoutCheck = await client.query(
      `SELECT 1 FROM public.room_blackouts
       WHERE room_id = $1
         AND CURRENT_TIMESTAMP >= (start_date + start_time)
         AND CURRENT_TIMESTAMP < (end_date + end_time)
       LIMIT 1`,
      [row.room_id]
    );

    let targetRoomStatus = "AVAILABLE";
    if (blackoutCheck.rowCount > 0 || row.room_base_status === "MAINTENANCE") {
      targetRoomStatus = "MAINTENANCE";
    } else if (row.room_base_status === "INACTIVE") {
      targetRoomStatus = "INACTIVE";
    }

    await client.query(
      `UPDATE public.room_details
       SET occupancy_status = $1
       WHERE room_id = $2`,
      [targetRoomStatus, row.room_id]
    );

    // 8. Record scan log
    await client.query(
      `INSERT INTO public.qr_scan_logs
         (reservation_id, user_id, scan_type, qr_token, is_successful, ip_address, user_agent)
       VALUES ($1, $2, 'CHECK_OUT', $3, TRUE, $4, $5)`,
      [reservationId, sessionUserId, qrToken.trim(), req.ip || null, req.headers["user-agent"] || null]
    );

    // 9. Audit log and notification
    await client.query(
      `INSERT INTO public.admin_audit_logs (user_id, action_type, entity_type, entity_id, details, ip_address)
       VALUES ($1, 'QR_CHECK_OUT', 'RESERVATION', $2, $3, $4)`,
      [
        sessionUserId,
        String(reservationId),
        JSON.stringify({
          room_id: row.room_id,
          room_name: row.room_name,
          is_early,
          is_late,
          late_minutes,
        }),
        req.ip || null,
      ]
    );

    const message = is_early
      ? `Checked out early from ${row.room_name}. Key returned.`
      : is_late
        ? `Checked out of ${row.room_name}. Key returned (${late_minutes} minutes late).`
        : `Checked out of ${row.room_name}. Key returned.`;

    await createNotification(client, {
      userId: sessionUserId,
      title: "Key Returned & Checked Out",
      message,
      link: "/my-reservations",
    });

    await client.query("COMMIT");

    return res.status(200).json({
      message: "Check-out successful. Key returned and room is now available.",
      reservation_id: reservationId,
      reservation_status: "CHECKED_OUT",
      key_status: "RETURNED",
      room_status: targetRoomStatus,
      actual_checkout_time: nowTs,
      scheduled_start_time: row.start_time,
      scheduled_end_time: row.end_time,
      is_early,
      is_late,
      late_minutes,
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("Check-out error:", error);
    return res.status(500).json({ error: "Failed to process check-out" });
  } finally {
    client.release();
  }
}

/**
 * GET /api/rooms/keys
 * Lists all room keys and their real-time statuses (AVAILABLE, RELEASED, RETURNED, OVERDUE)
 */
async function getRoomKeys(req, res) {
  const user = req.session?.user;
  if (!user) {
    return res.status(401).json({ error: "Authentication required" });
  }

  const { status, room_id } = req.query || {};

  try {
    const conditions = [];
    const values = [];

    if (status) {
      values.push(status.toUpperCase());
      conditions.push(`rk.status = $${values.length}`);
    }

    if (room_id) {
      const parsedRoomId = Number(room_id);
      if (Number.isInteger(parsedRoomId) && parsedRoomId > 0) {
        values.push(parsedRoomId);
        conditions.push(`rk.room_id = $${values.length}`);
      }
    }

    // Scoping for college admins
    if (user.role === "ADMIN") {
      let adminCollegeId = user.collegeId;
      if (adminCollegeId === undefined) {
        const caRes = await pool.query(`SELECT college_id FROM public.college_admins WHERE user_id = $1`, [user.userId]);
        adminCollegeId = caRes.rows[0]?.college_id || null;
        user.collegeId = adminCollegeId;
      }
      if (adminCollegeId) {
        values.push(adminCollegeId);
        conditions.push(`(rd.college_id = $${values.length} OR rd.college_id IS NULL)`);
      }
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

    const result = await pool.query(
      `SELECT
         rk.key_id,
         rk.room_id,
         rk.key_code,
         rk.status AS key_status,
         rk.released_to,
         rk.released_at,
         rk.returned_at,
         rk.is_late_return,
         rk.late_minutes,
         rm.room_name,
         rm.location,
         COALESCE(rd.occupancy_status, 'AVAILABLE') AS room_status,
         c.college_name,
         u.first_name AS borrower_first_name,
         u.last_name AS borrower_last_name,
         u.email AS borrower_email,
         u.school_id AS borrower_school_id
       FROM public.room_keys rk
       JOIN public.rooms rm ON rm.room_id = rk.room_id
       LEFT JOIN public.room_details rd ON rd.room_id = rm.room_id
       LEFT JOIN public.colleges c ON c.college_id = rd.college_id
       LEFT JOIN public.users u ON u.user_id = rk.released_to
       ${whereClause}
       ORDER BY rk.room_id ASC`,
      values
    );

    return res.json({ keys: result.rows });
  } catch (error) {
    console.error("Get room keys error:", error);
    return res.status(500).json({ error: "Failed to load room keys" });
  }
}

/**
 * GET /api/admin/late-returns
 * Lists late key returns and overdue keys for administrator review
 */
async function getLateReturns(req, res) {
  const user = req.session?.user;
  if (!user || !["ADMIN", "SUPER_ADMIN"].includes(user.role)) {
    return res.status(403).json({ error: "Admin access required" });
  }

  try {
    const result = await pool.query(
      `SELECT
         rk.key_id,
         rk.key_code,
         rk.room_id,
         rm.room_name,
         rm.location,
         rk.status AS key_status,
         rk.released_at,
         rk.returned_at,
         rk.is_late_return,
         rk.late_minutes,
         u.user_id AS borrower_user_id,
         u.first_name,
         u.last_name,
         u.email,
         u.school_id,
         r.reservation_id,
         TO_CHAR(r.reservation_date, 'YYYY-MM-DD') AS reservation_date,
         r.start_time,
         r.end_time,
         rl.actual_checkout_time
       FROM public.room_keys rk
       JOIN public.rooms rm ON rm.room_id = rk.room_id
       LEFT JOIN public.room_details rd ON rd.room_id = rm.room_id
       LEFT JOIN public.users u ON u.user_id = rk.released_to
       LEFT JOIN public.reservations r ON r.reservation_id = rk.current_reservation_id
       LEFT JOIN public.reservation_lifecycle rl ON rl.reservation_id = r.reservation_id
       WHERE rk.is_late_return = TRUE OR rk.status = 'OVERDUE'
       ORDER BY rk.returned_at DESC NULLS FIRST, rk.released_at DESC`
    );

    return res.json({ late_returns: result.rows });
  } catch (error) {
    console.error("Get late returns error:", error);
    return res.status(500).json({ error: "Failed to load late return records" });
  }
}

module.exports = {
  ensureReservationLifecycle,
  getReservationQR,
  checkInWithQR,
  checkOutWithQR,
  getRoomKeys,
  getLateReturns,
};
