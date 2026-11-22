const pool = require("../../db");
const { createNotification } = require("../services/notificationService");
const { handleErrorResponse } = require("../middleware/dbErrorMapper");
const { logEntityChange } = require("../services/entityChangeLogService");

// ADMIN CHECK (allows College Admin and Super Admin)
function requireAdmin(req, res) {
  if (!req.session?.user || !["ADMIN", "SUPER_ADMIN"].includes(req.session.user.role)) {
    res.status(403).json({ message: "Admin access required." });
    return false;
  }

  return true;
}

// GET ALL USERS (Scoped by college for College Admin; campus-wide for Super Admin)
async function getUsers(req, res) {
  if (!requireAdmin(req, res)) return;

  try {
    const conditions = ["COALESCE(uc.is_deleted, FALSE) = FALSE"];
    const values = [];

    if (req.session.user.role === "ADMIN") {
      let adminCollegeId = req.session.user.collegeId;
      if (adminCollegeId === undefined) {
        const caRes = await pool.query(
          `SELECT college_id FROM public.college_admins WHERE user_id = $1`,
          [req.session.user.userId]
        );
        adminCollegeId = caRes.rows[0]?.college_id || null;
        req.session.user.collegeId = adminCollegeId;
      }
      if (adminCollegeId) {
        values.push(adminCollegeId);
        conditions.push(`uc.college_id = $${values.length}`);
      }
    } else if (req.session.user.role === "SUPER_ADMIN" && req.query.college_id) {
      const parsed = Number(req.query.college_id);
      if (Number.isInteger(parsed) && parsed > 0) {
        values.push(parsed);
        conditions.push(`uc.college_id = $${values.length}`);
      }
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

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
        uc.college_id,
        c.college_name,
        c.college_code,
        uc.department_id,
        d.department_name,
        d.program_code,
        iv.verification_id,
        iv.status AS institutional_status
      FROM public.users u
      JOIN public.roles r ON r.role_id = u.role_id
      LEFT JOIN public.user_colleges uc ON uc.user_id = u.user_id
      LEFT JOIN public.colleges c ON c.college_id = uc.college_id
      LEFT JOIN public.departments d ON d.department_id = uc.department_id
      LEFT JOIN LATERAL (
        SELECT verification_id, status
        FROM public.institutional_verifications
        WHERE user_id = u.user_id
        ORDER BY submitted_at DESC, verification_id DESC
        LIMIT 1
      ) iv ON TRUE
      ${whereClause}
      ORDER BY u.user_id
    `, values);

    res.json({
      users: result.rows.map((u) => ({
        id: u.user_id,
        name: [u.first_name, u.middle_name, u.last_name]
          .filter(Boolean)
          .join(" "),
        email: u.email,
        school_id: u.school_id,
        schoolId: u.school_id,
        role: u.role_name[0] + u.role_name.slice(1).toLowerCase(),
        role_name: u.role_name,
        account_status: u.account_status,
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
        college_id: u.college_id,
        college_name: u.college_name,
        college_code: u.college_code,
        department_id: u.department_id,
        department_name: u.department_name,
        program_code: u.program_code,
        institutional_status: u.institutional_status || null,
        verification_id: u.verification_id || null,
      })),
    });
  } catch (error) {
    console.error("Get users error:", error);
    res.status(500).json({ message: "Failed to fetch users." });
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

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const result = await client.query(
      `UPDATE public.users
       SET account_status = $1
       WHERE user_id = $2
       RETURNING user_id, account_status`,
      [status, userId],
    );

    if (!result.rowCount) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "User not found." });
    }

    await client.query(
      `INSERT INTO public.admin_audit_logs (user_id, action_type, entity_type, entity_id, details, ip_address, user_agent)
       VALUES ($1, 'USER_STATUS_CHANGE', 'USER', $2, $3, $4, $5)`,
      [
        req.session.user.userId,
        String(userId),
        JSON.stringify({ new_status: status }),
        req.ip || null,
        req.headers["user-agent"] || null,
      ]
    );

    // If account is suspended, invalidate all active sessions immediately
    if (status === "SUSPENDED") {
      await client.query(
        `DELETE FROM public.session
         WHERE (sess::jsonb -> 'user' ->> 'userId')::int = $1`,
        [userId]
      );
    }

    await client.query("COMMIT");

    return res.json({
      userId: result.rows[0].user_id,
      status: result.rows[0].account_status,
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("Update user status error:", error);
    return res.status(500).json({ message: "Failed to update account status." });
  } finally {
    client.release();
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

    // Scoping check for College Admin
    if (req.session.user.role === "ADMIN") {
      const ucRes = await client.query(
        `SELECT college_id FROM public.user_colleges WHERE user_id = $1`,
        [userId]
      );
      const facultyCollegeId = ucRes.rows[0]?.college_id;
      if (facultyCollegeId !== null && facultyCollegeId !== undefined && facultyCollegeId !== req.session.user.collegeId) {
        await client.query("ROLLBACK");
        return res.status(403).json({
          message: "You can only approve faculty belonging to your assigned college.",
        });
      }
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

    await client.query(
      `INSERT INTO public.admin_audit_logs (user_id, action_type, entity_type, entity_id, details, ip_address, user_agent)
       VALUES ($1, 'FACULTY_APPROVE', 'USER', $2, $3, $4, $5)`,
      [
        req.session.user.userId,
        String(userId),
        JSON.stringify({ verification_id: request.rows[0].verification_id }),
        req.ip || null,
        req.headers["user-agent"] || null,
      ]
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

    // Scoping check for College Admin
    if (req.session.user.role === "ADMIN") {
      const ucRes = await client.query(
        `SELECT college_id FROM public.user_colleges WHERE user_id = $1`,
        [userId]
      );
      const facultyCollegeId = ucRes.rows[0]?.college_id;
      if (facultyCollegeId !== null && facultyCollegeId !== undefined && facultyCollegeId !== req.session.user.collegeId) {
        await client.query("ROLLBACK");
        return res.status(403).json({
          message: "You can only reject faculty belonging to your assigned college.",
        });
      }
    }

    await client.query(
      `UPDATE public.institutional_verifications
       SET status = 'REJECTED',
           reviewed_by = $1,
           reviewed_at = CURRENT_TIMESTAMP
       WHERE verification_id = $2`,
      [req.session.user.userId, request.rows[0].verification_id],
    );

    await client.query(
      `INSERT INTO public.admin_audit_logs (user_id, action_type, entity_type, entity_id, details, ip_address, user_agent)
       VALUES ($1, 'FACULTY_REJECT', 'USER', $2, $3, $4, $5)`,
      [
        req.session.user.userId,
        String(userId),
        JSON.stringify({ verification_id: request.rows[0].verification_id }),
        req.ip || null,
        req.headers["user-agent"] || null,
      ]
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

// GET MY PROFILE
async function getMyProfile(req, res) {
  const sessionUser = req.session?.user;
  if (!sessionUser) {
    return res.status(401).json({ message: "Authentication required." });
  }

  try {
    const result = await pool.query(
      `SELECT
         u.user_id,
         u.first_name,
         u.middle_name,
         u.last_name,
         u.email,
         u.school_id,
         u.phone_number,
         u.account_status,
         r.role_name,
         EXISTS (
           SELECT 1
           FROM public.email_verifications ev
           WHERE ev.user_id = u.user_id AND ev.verified_at IS NOT NULL
         ) AS is_email_verified,
         iv.status AS institutional_status,
         iv.remarks AS institutional_remarks,
         s.academic_year AS semester_academic_year,
         s.semester_name AS semester_name
       FROM public.users u
       JOIN public.roles r ON r.role_id = u.role_id
       LEFT JOIN LATERAL (
         SELECT iv_inner.verification_id, iv_inner.status, iv_inner.remarks, iv_inner.semester_id
         FROM public.institutional_verifications iv_inner
         WHERE iv_inner.user_id = u.user_id
         ORDER BY iv_inner.submitted_at DESC, iv_inner.verification_id DESC
         LIMIT 1
       ) iv ON TRUE
       LEFT JOIN public.semesters s ON s.semester_id = iv.semester_id
       WHERE u.user_id = $1`,
      [sessionUser.userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: "User account not found." });
    }

    const row = result.rows[0];
    return res.json({
      user: {
        userId: row.user_id,
        id: row.user_id,
        firstName: row.first_name,
        middleName: row.middle_name,
        lastName: row.last_name,
        email: row.email,
        schoolId: row.school_id,
        phoneNumber: row.phone_number,
        accountStatus: row.account_status,
        role: row.role_name,
        isEmailVerified: row.is_email_verified,
        verificationId: row.verification_id || null,
        verification_id: row.verification_id || null,
        institutionalStatus: row.institutional_status || null,
        institutionalRemarks: row.institutional_remarks || null,
        semester: row.semester_academic_year
          ? `${row.semester_academic_year} ${row.semester_name}`
          : null,
      },
    });
  } catch (error) {
    console.error("Get my profile error:", error);
    return res.status(500).json({ message: "Failed to load profile." });
  }
}

// UPDATE MY PROFILE
async function updateMyProfile(req, res) {
  const sessionUser = req.session?.user;
  if (!sessionUser) {
    return res.status(401).json({ message: "Authentication required." });
  }

  const { firstName, middleName, lastName, phoneNumber } = req.body || {};

  if (firstName !== undefined && (typeof firstName !== "string" || !firstName.trim())) {
    return res.status(400).json({ message: "First name cannot be empty." });
  }

  if (lastName !== undefined && (typeof lastName !== "string" || !lastName.trim())) {
    return res.status(400).json({ message: "Last name cannot be empty." });
  }

  try {
    const existing = await pool.query(
      `SELECT first_name, middle_name, last_name, phone_number
       FROM public.users WHERE user_id = $1`,
      [sessionUser.userId]
    );

    if (existing.rowCount === 0) {
      return res.status(404).json({ message: "User account not found." });
    }

    const current = existing.rows[0];

    const updatedFirst = firstName !== undefined ? firstName.trim() : current.first_name;
    const updatedMiddle = middleName !== undefined ? (middleName ? middleName.trim() : null) : current.middle_name;
    const updatedLast = lastName !== undefined ? lastName.trim() : current.last_name;
    const updatedPhone = phoneNumber !== undefined ? (phoneNumber ? phoneNumber.trim() : null) : current.phone_number;

    const result = await pool.query(
      `UPDATE public.users
       SET first_name = $1,
           middle_name = $2,
           last_name = $3,
           phone_number = $4
       WHERE user_id = $5
       RETURNING user_id, first_name, middle_name, last_name, email, school_id, phone_number, account_status`,
      [updatedFirst, updatedMiddle, updatedLast, updatedPhone, sessionUser.userId]
    );

    // Refresh user session cache
    req.session.user.firstName = updatedFirst;
    req.session.user.middleName = updatedMiddle;
    req.session.user.lastName = updatedLast;

    return res.json({
      message: "Profile updated successfully.",
      user: {
        userId: result.rows[0].user_id,
        firstName: result.rows[0].first_name,
        middleName: result.rows[0].middle_name,
        lastName: result.rows[0].last_name,
        email: result.rows[0].email,
        schoolId: result.rows[0].school_id,
        phoneNumber: result.rows[0].phone_number,
        accountStatus: result.rows[0].account_status,
      },
    });
  } catch (error) {
    console.error("Update my profile error:", error);
    return res.status(500).json({ message: "Failed to update profile." });
  }
}

// CHANGE PASSWORD
async function changePassword(req, res) {
  const sessionUser = req.session?.user;
  if (!sessionUser) {
    return res.status(401).json({ message: "Authentication required." });
  }

  const bcrypt = require("bcrypt");
  const { currentPassword, newPassword } = req.body || {};

  if (!currentPassword || !newPassword) {
    return res.status(400).json({
      message: "Both current password and new password are required.",
    });
  }

  if (typeof newPassword !== "string" || newPassword.length < 8) {
    return res.status(400).json({
      message: "New password must be at least 8 characters long.",
    });
  }

  try {
    const userResult = await pool.query(
      `SELECT user_id, password_hash
       FROM public.users
       WHERE user_id = $1`,
      [sessionUser.userId]
    );

    if (userResult.rows.length === 0) {
      return res.status(404).json({ message: "User account not found." });
    }

    const user = userResult.rows[0];
    const passwordMatches = await bcrypt.compare(currentPassword, user.password_hash);

    if (!passwordMatches) {
      return res.status(400).json({ message: "Current password is incorrect." });
    }

    const newHash = await bcrypt.hash(newPassword, 10);

    await pool.query(
      `UPDATE public.users
       SET password_hash = $1
       WHERE user_id = $2`,
      [newHash, sessionUser.userId]
    );

    await createNotification(pool, {
      userId: sessionUser.userId,
      title: "Password updated",
      message: "Your account password was successfully changed.",
      link: "/settings",
    });

    // Invalidate all OTHER sessions for this user so only current session remains valid
    if (req.sessionID) {
      await pool.query(
        `DELETE FROM public.session 
         WHERE (sess::jsonb -> 'user' ->> 'userId')::int = $1 AND sid != $2`,
        [sessionUser.userId, req.sessionID]
      ).catch((err) => console.error("Error invalidating alternate sessions on password change:", err.message));
    }

    return res.json({ message: "Password updated successfully." });
  } catch (error) {
    console.error("Change password error:", error);
    return res.status(500).json({ message: "Failed to change password." });
  }
}

module.exports = {
  getUsers,
  updateUserStatus,
  approveFaculty,
  rejectFaculty,
  getMyProfile,
  updateMyProfile,
  changePassword,
};