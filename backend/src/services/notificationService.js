async function createNotification(
  client,
  { userId, title, message, link = "/my-reservations" },
) {
  await client.query(
    `INSERT INTO public.notifications (user_id, title, message, link)
     VALUES ($1, $2, $3, $4)`,
    [userId, title, message, link],
  );
}

module.exports = { createNotification };
