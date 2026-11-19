/**
 * Reservation Lifecycle Service
 * Handles automatic transitions:
 *  - No-show detection after check-in grace period
 *  - Overdue key tracking past reservation end time
 *  - Completion synchronization
 */

async function markNoShowReservations(client) {
  // Find reservations that passed the check-in grace window without checking in.
  // Must NOT mark cancelled reservations as no-shows.
  const overdueUncheckedRes = await client.query(
    `SELECT
       r.reservation_id,
       r.user_id,
       r.room_id,
       TO_CHAR(r.reservation_date, 'YYYY-MM-DD') AS reservation_date,
       r.start_time,
       r.end_time,
       COALESCE(rl.checkin_grace_minutes, 15) AS grace_minutes
     FROM public.reservations r
     LEFT JOIN public.reservation_lifecycle rl ON rl.reservation_id = r.reservation_id
     WHERE r.status = 'APPROVED'
       AND r.status <> 'CANCELLED'
       AND (rl.reservation_status IS NULL OR rl.reservation_status = 'APPROVED')
       AND rl.actual_checkin_time IS NULL
       AND CURRENT_TIMESTAMP > (r.reservation_date + r.start_time + (COALESCE(rl.checkin_grace_minutes, 15) || ' minutes')::interval)
     FOR UPDATE OF r`
  );

  const marked = [];

  for (const row of overdueUncheckedRes.rows) {
    // Record no-show with timestamp
    await client.query(
      `INSERT INTO public.reservation_lifecycle
         (reservation_id, reservation_status, no_show_recorded_at, updated_at, qr_token, checkin_grace_minutes)
       VALUES ($1, 'NO_SHOW', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, $2, $3)
       ON CONFLICT (reservation_id) DO UPDATE
       SET reservation_status = 'NO_SHOW',
           no_show_recorded_at = CURRENT_TIMESTAMP,
           updated_at = CURRENT_TIMESTAMP`,
      [row.reservation_id, `NS-${row.reservation_id}-${Date.now()}`, row.grace_minutes]
    );

    // Free the reservation slot in legacy table
    await client.query(
      `UPDATE public.reservations
       SET status = 'DONE',
           updated_at = CURRENT_TIMESTAMP
       WHERE reservation_id = $1`,
      [row.reservation_id]
    );

    // Reset room key to AVAILABLE
    await client.query(
      `UPDATE public.room_keys
       SET status = 'AVAILABLE',
           current_reservation_id = NULL,
           updated_at = CURRENT_TIMESTAMP
       WHERE room_id = $1 AND current_reservation_id = $2`,
      [row.room_id, row.reservation_id]
    );

    // Ensure room is AVAILABLE
    await client.query(
      `UPDATE public.room_details
       SET occupancy_status = 'AVAILABLE'
       WHERE room_id = $1 AND occupancy_status = 'IN_USE'`,
      [row.room_id]
    );

    // Record audit log
    await client.query(
      `INSERT INTO public.admin_audit_logs (user_id, action_type, entity_type, entity_id, details)
       VALUES ($1, 'NO_SHOW_RECORDED', 'RESERVATION', $2, $3)`,
      [
        row.user_id,
        String(row.reservation_id),
        JSON.stringify({
          reason: `No-show recorded: user did not check in within ${row.grace_minutes} minutes grace period`,
          start_time: row.start_time,
          reservation_date: row.reservation_date,
        }),
      ]
    );

    marked.push(row);
  }

  return marked;
}

async function flagOverdueKeys(client) {
  // Find room keys that are RELEASED but past the reservation scheduled end time
  const overdueKeysRes = await client.query(
    `SELECT
       rk.key_id,
       rk.room_id,
       rk.key_code,
       rk.released_to,
       rk.current_reservation_id,
       r.reservation_date,
       r.end_time,
       ROUND(EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - (r.reservation_date + r.end_time))) / 60)::int AS late_minutes
     FROM public.room_keys rk
     JOIN public.reservations r ON r.reservation_id = rk.current_reservation_id
     LEFT JOIN public.reservation_lifecycle rl ON rl.reservation_id = r.reservation_id
     WHERE rk.status = 'RELEASED'
       AND CURRENT_TIMESTAMP > (r.reservation_date + r.end_time)`
  );

  for (const row of overdueKeysRes.rows) {
    await client.query(
      `UPDATE public.room_keys
       SET status = 'OVERDUE',
           is_late_return = TRUE,
           late_minutes = $1,
           updated_at = CURRENT_TIMESTAMP
       WHERE key_id = $2`,
      [Math.max(1, row.late_minutes), row.key_id]
    );
  }

  return overdueKeysRes.rows.length;
}

async function markCompletedReservations(client) {
  // Complete past reservations that have already concluded or checked out
  const result = await client.query(
    `UPDATE public.reservations
     SET status = 'DONE',
         updated_at = CURRENT_TIMESTAMP
     WHERE status = 'APPROVED'
       AND (reservation_date + end_time) <= CURRENT_TIMESTAMP
     RETURNING reservation_id, user_id`
  );

  return result.rows;
}

async function syncCompletedReservations(pool) {
  let client;
  try {
    client = await pool.connect();

    // 1. Mark No-Shows
    const noShows = await markNoShowReservations(client);
    for (const res of noShows) {
      await client.query(
        `INSERT INTO public.notifications (user_id, title, message, link)
         VALUES ($1, $2, $3, $4)`,
        [
          res.user_id,
          "Reservation Marked as No-Show",
          "Your reservation was cancelled and marked as No-Show because you did not check in within the grace period.",
          "/my-reservations",
        ]
      ).catch(() => {});
    }

    // 2. Flag Overdue Keys
    await flagOverdueKeys(client);

    // 3. Mark completed normal reservations
    const completed = await markCompletedReservations(client);
    for (const reservation of completed) {
      await client.query(
        `INSERT INTO public.notifications (user_id, title, message, link)
         VALUES ($1, $2, $3, $4)`,
        [
          reservation.user_id,
          "Reservation completed",
          "Your reservation has been marked as completed.",
          "/my-reservations",
        ]
      ).catch(() => {});
    }

    return completed.length + noShows.length;
  } catch (err) {
    console.error("Lifecycle sync error:", err.message);
    return 0;
  } finally {
    if (client) client.release();
  }
}

module.exports = {
  markNoShowReservations,
  flagOverdueKeys,
  markCompletedReservations,
  syncCompletedReservations,
};
