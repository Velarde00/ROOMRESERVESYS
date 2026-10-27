const pool = require("../../db");

async function getNotifications(req, res) {
  const user = req.session?.user;

  if (!user) {
    return res.status(401).json({ error: "Authentication required" });
  }

  try {
    const result = await pool.query(
      `SELECT notification_id, title, message, link, is_read, created_at
       FROM public.notifications
       WHERE user_id = $1
       ORDER BY created_at DESC, notification_id DESC
       LIMIT 50`,
      [user.userId],
    );

    return res.json({
      notifications: result.rows,
      unreadCount: result.rows.filter((notification) => !notification.is_read)
        .length,
    });
  } catch (error) {
    console.error("Get notifications error:", error);
    return res.status(500).json({ error: "Failed to load notifications" });
  }
}

async function markNotificationsRead(req, res) {
  const user = req.session?.user;

  if (!user) {
    return res.status(401).json({ error: "Authentication required" });
  }

  try {
    await pool.query(
      `UPDATE public.notifications
       SET is_read = TRUE, read_at = CURRENT_TIMESTAMP
       WHERE user_id = $1 AND is_read = FALSE`,
      [user.userId],
    );

    return res.status(204).send();
  } catch (error) {
    console.error("Mark notifications read error:", error);
    return res.status(500).json({ error: "Failed to update notifications" });
  }
}

module.exports = { getNotifications, markNotificationsRead };
