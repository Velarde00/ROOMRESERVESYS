const pool = require("../../db");
const { createNotification } = require("../services/notificationService");

// ADMIN CHECK
function requireAdmin(req, res) {
  if (!req.session?.user || req.session.user.role !== "ADMIN") {
    res.status(403).json({ message: "Admin access required." });
    return false;
  }

  return true;
}

// GET ALL USERS
async function getUsers(req, res) {
  if (!requireAdmin(req, res)) return;

  try {
    const result = await pool.query(`
      SELECT
        u.user_id,
        u.first_name,
        u.middle_name,
        u.last_name,
        u.email,
        u.school_id,
        u.account_status,
        r.role_name,
        iv.verification_id,
        iv.status AS institutional_status
      FROM public.users u
      JOIN public.roles r ON r.role_id = u.role_id
      LEFT JOIN LATERAL (
        SELECT verification_id, status
        FROM public.institutional_verifications
        WHERE user_id = u.user_id
        ORDER BY submitted_at DESC, verification_id DESC
        LIMIT 1
      ) iv ON TRUE
      ORDER BY u.user_id
    `);

    res.json({
      users: result.rows.map((u) => ({
        id: u.user_id,
        name: [u.first_name, u.middle_name, u.last_name]
          .filter(Boolean)
          .join(" "),
        email: u.email,
        schoolId: u.school_id,
        role: u.role_name[0] + u.role_name.slice(1).toLowerCase(),
        status:
          ["FACULTY", "STUDENT"].includes(u.role_name)
            ? ({
                PENDING: "Pending",
                APPROVED: "Active",
                REJECTED: "Rejected",
              }[u.institutional_status] || "Pending")
            : u.account_status === "SUSPENDED"
              ? "Suspended"
              : "Active",
      })),
    });
  } catch (error) {
    console.error("Get users error:", error);
    res.status(500).json({ message: "Failed to load users." });
  }
}

// SUSPEND OR RESTORE ACCOUNT
async function updateUserStatus(req, res) {
  if (!requireAdmin(req, res)) return;

  const userId = Number(req.params.id);
  const { status } = req.body;

  if (!Number.isInteger(userId) || userId < 1) {
    return res.status(400).json({ message: "Invalid user ID." });
  }

  if (!["ACTIVE", "SUSPENDED"].includes(status)) {
    return res.status(400).json({ message: "Invalid account status." });
  }

  if (userId === Number(req.session.user.userId)) {
    return res.status(400).json({
      message: "You cannot suspend your own account.",
    });
  }

  try {
    const result = await pool.query(
      `UPDATE public.users
       SET account_status = $1
       WHERE user_id = $2
       RETURNING user_id, account_status`,
      [status, userId],
    );

    if (!result.rowCount) {
      return res.status(404).json({ message: "User not found." });
    }

    res.json({
      userId: result.rows[0].user_id,
      status: result.rows[0].account_status,
    });
  } catch (error) {
    console.error("Update user status error:", error);
    res.status(500).json({ message: "Failed to update account status." });
  }
}

// APPROVE FACULTY APPLICATION
async function approveFaculty(req, res) {
  if (!requireAdmin(req, res)) return;

  const userId = Number(req.params.id);

  if (!Number.isInteger(userId) || userId < 1) {
    return res.status(400).json({ message: "Invalid user ID." });
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const user = await client.query(
      `SELECT user_id
       FROM public.users u
       JOIN public.roles r ON r.role_id = u.role_id
       WHERE u.user_id = $1 AND r.role_name = 'FACULTY'`,
      [userId],
    );

    if (!user.rowCount) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Faculty user not found." });
    }

    const request = await client.query(
      `SELECT iv.verification_id
       FROM public.institutional_verifications iv
       JOIN public.semesters s ON s.semester_id = iv.semester_id
       WHERE iv.user_id = $1
         AND iv.verification_type = 'FACULTY'
         AND iv.status = 'PENDING'
         AND s.is_current = TRUE
       ORDER BY iv.submitted_at DESC, iv.verification_id DESC
       LIMIT 1`,
      [userId],
    );

    if (!request.rowCount) {
      await client.query("ROLLBACK");
      return res.status(409).json({
        message: "No pending faculty application found.",
      });
    }

    await client.query(
      `UPDATE public.institutional_verifications
       SET status = 'APPROVED',
           reviewed_by = $1,
           reviewed_at = CURRENT_TIMESTAMP
       WHERE verification_id = $2`,
      [req.session.user.userId, request.rows[0].verification_id],
    );

    await createNotification(client, {
      userId,
      title: "Faculty account approved",
      message: "Your faculty account has been approved. You can now log in.",
      link: "/login",
    });

    await client.query("COMMIT");
    res.json({ message: "Faculty application approved." });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Approve faculty error:", error);
    res.status(500).json({ message: "Failed to approve faculty." });
  } finally {
    client.release();
  }
}

async function rejectFaculty(req, res) {
  if (!requireAdmin(req, res)) return;

  const userId = Number(req.params.id);
  if (!Number.isInteger(userId) || userId < 1) {
    return res.status(400).json({ message: "Invalid user ID." });
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    const request = await client.query(
      `SELECT iv.verification_id
       FROM public.institutional_verifications iv
       JOIN public.semesters s ON s.semester_id = iv.semester_id
       JOIN public.users u ON u.user_id = iv.user_id
       JOIN public.roles r ON r.role_id = u.role_id
       WHERE iv.user_id = $1 AND r.role_name = 'FACULTY'
         AND iv.verification_type = 'FACULTY'
         AND iv.status = 'PENDING'
         AND s.is_current = TRUE
       ORDER BY iv.submitted_at DESC, iv.verification_id DESC
       LIMIT 1`,
      [userId],
    );

    if (!request.rowCount) {
      await client.query("ROLLBACK");
      return res.status(409).json({ message: "No pending faculty application found." });
    }

    await client.query(
      `UPDATE public.institutional_verifications
       SET status = 'REJECTED',
           reviewed_by = $1,
           reviewed_at = CURRENT_TIMESTAMP
       WHERE verification_id = $2`,
      [req.session.user.userId, request.rows[0].verification_id],
    );
    await createNotification(client, {
      userId,
      title: "Faculty application rejected",
      message: "Your faculty application was rejected by an administrator.",
      link: "/login",
    });
    await client.query("COMMIT");
    return res.json({ message: "Faculty application rejected." });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Reject faculty error:", error);
    return res.status(500).json({ message: "Failed to reject faculty." });
  } finally {
    client.release();
  }
}

module.exports = { getUsers, updateUserStatus, approveFaculty, rejectFaculty };