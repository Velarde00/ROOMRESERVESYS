async function markCompletedReservations(client) {
  const result = await client.query(
    `UPDATE public.reservations
     SET status = 'DONE'
     WHERE status = 'APPROVED'
       AND (reservation_date + end_time) <= CURRENT_TIMESTAMP
     RETURNING reservation_id, user_id`,
  );

  return result.rows;
}

async function syncCompletedReservations(pool) {
  const completed = await markCompletedReservations(pool);

  for (const reservation of completed) {
    await pool.query(
      `INSERT INTO public.reservation_status_history
         (reservation_id, old_status, new_status, changed_by, reason)
       VALUES ($1, 'APPROVED', 'DONE', NULL, 'Automated completion after scheduled booking end')`,
      [reservation.reservation_id]
    ).catch((err) => console.error("History logging error:", err.message));

    await pool.query(
      `INSERT INTO public.notifications (user_id, title, message, link)
       VALUES ($1, $2, $3, $4)`,
      [
        reservation.user_id,
        "Reservation completed",
        "Your reservation has been marked as completed.",
        "/my-reservations",
      ],
    );
  }

  return completed.length;
}

module.exports = { markCompletedReservations, syncCompletedReservations };
