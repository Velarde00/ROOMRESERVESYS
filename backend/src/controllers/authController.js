const pool = require("../../db");
const bcrypt = require("bcrypt");
const crypto = require("crypto");
const transporter = require("../config/mailer");
const { handleErrorResponse } = require("../middleware/dbErrorMapper");
const { logEntityChange } = require("../services/entityChangeLogService");

// REGISTER
async function register(req, res) {
  const {
    firstName,
    middleName,
    lastName,
    email,
    schoolId,
    password,
    role,
  } = req.body;

  if (!firstName || !lastName || !email || !schoolId || !password || !role) {
    return res.status(400).json({
      message: "Please complete all required fields.",
    });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const normalizedSchoolId = schoolId.trim();
  const normalizedRole = role.trim().toUpperCase();

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (!emailRegex.test(normalizedEmail)) {
    return res.status(400).json({
      message: "Please provide a valid email address.",
    });
  }

 if (!["STUDENT", "FACULTY"].includes(normalizedRole)) {
  return res.status(403).json({
    message:
      "Only student and faculty accounts can be registered.",
  });
}

  if (password.length < 8) {
    return res.status(400).json({
      message: "Password must be at least 8 characters long.",
    });
  }

  let client;
  let userId;
  let verificationToken;

  try {
    client = await pool.connect();

    await client.query("BEGIN");

    // Find the selected role.
    const roleResult = await client.query(
      `SELECT role_id
       FROM public.roles
       WHERE UPPER(role_name) = $1`,
      [normalizedRole],
    );

    if (roleResult.rows.length === 0) {
      await client.query("ROLLBACK");

      return res.status(400).json({
        message: "Account role is not configured.",
      });
    }

    const roleId = roleResult.rows[0].role_id;

    const semesterResult = await client.query(
      `SELECT semester_id
       FROM public.semesters
       WHERE is_current = TRUE
       LIMIT 1`,
    );

    if (semesterResult.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(503).json({
        message: "Registration is temporarily unavailable because no current semester is configured.",
      });
    }

    const currentSemesterId = semesterResult.rows[0].semester_id;

    // Check whether the email already exists.
    const existingUser = await client.query(
      `SELECT
         u.user_id,
         u.password_hash,
         r.role_name
       FROM public.users u
       JOIN public.roles r ON r.role_id = u.role_id
       WHERE LOWER(u.email) = $1`,
      [normalizedEmail],
    );

    const existingSchoolId = await client.query(
      `SELECT user_id
       FROM public.users
       WHERE school_id = $1`,
      [normalizedSchoolId],
    );

    if (
      existingSchoolId.rows.length > 0 &&
      (existingUser.rows.length === 0 ||
        existingSchoolId.rows[0].user_id !== existingUser.rows[0].user_id)
    ) {
      await client.query("ROLLBACK");

      return res.status(409).json({
        message: "This school ID is already registered.",
      });
    }

    // If the account exists, check whether verification can be resent.
    if (existingUser.rows.length > 0) {
      const existing = existingUser.rows[0];

      // Do not allow the same email to use a different role.
      if (existing.role_name.toUpperCase() !== normalizedRole) {
        await client.query("ROLLBACK");

        return res.status(409).json({
          message: "This email address is already registered.",
        });
      }

      // Require the original password.
      const passwordMatches = await bcrypt.compare(
        password,
        existing.password_hash,
      );

      if (!passwordMatches) {
        await client.query("ROLLBACK");

        return res.status(409).json({
          message:
            "This email is already registered. Please use the original password to request verification.",
        });
      }

      // Check whether the account's email has already been verified.
      const verificationStatus = await client.query(
        `SELECT EXISTS (
           SELECT 1
           FROM public.email_verifications
           WHERE user_id = $1
             AND verified_at IS NOT NULL
         ) AS is_verified`,
        [existing.user_id],
      );

      if (verificationStatus.rows[0].is_verified) {
        await client.query("ROLLBACK");

        return res.status(409).json({
          message: "This email is already verified. Please log in.",
        });
      }

      const cooldown = await client.query(
        `SELECT created_at
         FROM public.email_verifications
         WHERE user_id = $1
         ORDER BY created_at DESC
         LIMIT 1`,
        [existing.user_id],
      );

      if (
        cooldown.rows.length > 0 &&
        Date.now() - new Date(cooldown.rows[0].created_at).getTime() < 60_000
      ) {
        await client.query("ROLLBACK");

        return res.status(429).json({
          message:
            "Please wait at least 60 seconds before requesting another verification email.",
        });
      }

      // Generate a fresh verification token.
      const newToken = crypto.randomBytes(32).toString("hex");

      // Store only the token hash in the database.
      const newTokenHash = crypto
        .createHash("sha256")
        .update(newToken)
        .digest("hex");

      await client.query(
        `INSERT INTO public.email_verifications
           (user_id, verification_code, expires_at)
         VALUES ($1, $2, NOW() + INTERVAL '60 minutes')`,
        [existing.user_id, newTokenHash],
      );

      await client.query("COMMIT");

      // Send a new verification email.
      try {
        await sendVerificationEmail({
          email: normalizedEmail,
          firstName,
          token: newToken,
        });

        return res.status(200).json({
          message:
            "A new verification email has been sent. Please check your inbox.",
        });
      } catch (emailError) {
        console.error("Resend verification email error:", emailError);

        return res.status(503).json({
          message:
            "Your account already exists, but the verification email could not be sent. Please try again later.",
        });
      }
    }

    // College and Department Affiliation
    const inputCollegeId = req.body.college_id !== undefined ? req.body.college_id : req.body.collegeId;
    const inputDeptId = req.body.department_id !== undefined ? req.body.department_id : req.body.departmentId;

    let parsedCollegeId = null;
    let parsedDeptId = null;

    if (inputCollegeId !== undefined && inputCollegeId !== null && inputCollegeId !== "") {
      const cId = Number(inputCollegeId);
      if (!Number.isInteger(cId) || cId < 1) {
        await client.query("ROLLBACK");
        return res.status(400).json({ message: "Invalid college ID." });
      }
      const collegeCheck = await client.query(
        `SELECT college_id FROM public.colleges WHERE college_id = $1 AND is_active = TRUE`,
        [cId]
      );
      if (collegeCheck.rowCount === 0) {
        await client.query("ROLLBACK");
        return res.status(400).json({ message: "Selected college is not available." });
      }
      parsedCollegeId = cId;
    }

    if (inputDeptId !== undefined && inputDeptId !== null && inputDeptId !== "") {
      const dId = Number(inputDeptId);
      if (!Number.isInteger(dId) || dId < 1) {
        await client.query("ROLLBACK");
        return res.status(400).json({ message: "Invalid academic program ID." });
      }
      const deptCheck = await client.query(
        `SELECT department_id FROM public.departments WHERE department_id = $1 AND is_active = TRUE`,
        [dId]
      );
      if (deptCheck.rowCount === 0) {
        await client.query("ROLLBACK");
        return res.status(400).json({ message: "Selected academic program is not available." });
      }
      parsedDeptId = dId;
    }

    // Hash the password before saving a new account.
    const passwordHash = await bcrypt.hash(password, 10);

    // Create the new account.
    const userResult = await client.query(
      `INSERT INTO public.users
         (first_name, middle_name, last_name, email, school_id, password_hash, role_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING user_id`,
      [
        firstName.trim(),
        middleName ? middleName.trim() : null,
        lastName.trim(),
        normalizedEmail,
        normalizedSchoolId,
        passwordHash,
        roleId,
      ],
    );

    userId = userResult.rows[0].user_id;

    // Persist college affiliation
    if (parsedCollegeId) {
      await client.query(
        `INSERT INTO public.user_colleges (user_id, college_id, department_id, is_deleted)
         VALUES ($1, $2, $3, FALSE)
         ON CONFLICT (user_id) DO UPDATE
         SET college_id = $2, department_id = $3, is_deleted = FALSE`,
        [userId, parsedCollegeId, parsedDeptId]
      );
    }

    // Both students and faculty must verify their email addresses.
    if (["STUDENT", "FACULTY"].includes(normalizedRole)) {
      verificationToken = crypto.randomBytes(32).toString("hex");

      const tokenHash = crypto
        .createHash("sha256")
        .update(verificationToken)
        .digest("hex");

      await client.query(
        `INSERT INTO public.email_verifications
           (user_id, verification_code, expires_at)
         VALUES ($1, $2, NOW() + INTERVAL '60 minutes')`,
        [userId, tokenHash],
      );
    }

    // Create the semester-specific institutional approval request.
    if (["STUDENT", "FACULTY"].includes(normalizedRole)) {
      const ivRes = await client.query(
        `INSERT INTO public.institutional_verifications
           (user_id, semester_id, verification_type)
         VALUES ($1, $2, $3)
         RETURNING verification_id`,
        [userId, currentSemesterId, normalizedRole],
      );

      if (parsedCollegeId) {
        await client.query(
          `INSERT INTO public.institutional_verification_colleges (verification_id, college_id)
           VALUES ($1, $2)
           ON CONFLICT (verification_id) DO UPDATE
           SET college_id = $2`,
          [ivRes.rows[0].verification_id, parsedCollegeId]
        );
      }
    }

    await logEntityChange({
      client,
      tableName: "users",
      recordId: userId,
      action: "INSERT",
      changedBy: userId,
      oldData: null,
      newData: {
        userId,
        email: normalizedEmail,
        schoolId: normalizedSchoolId,
        role: normalizedRole,
        collegeId: parsedCollegeId,
        departmentId: parsedDeptId,
      },
      ipAddress: req.ip || null,
    });

    await client.query("COMMIT");
  } catch (error) {
    if (client) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        console.error("Rollback error:", rollbackError.message);
      }
    }

    return handleErrorResponse(error, res, "Registration failed. Please try again.");
  } finally {
    if (client) {
      client.release();
    }
  }

  // Send the verification email for a new student account.
  if (verificationToken) {
    try {
      await sendVerificationEmail({
        email: normalizedEmail,
        firstName,
        token: verificationToken,
      });

      return res.status(201).json({
        message:
          "Verification email sent. It may take several minutes to arrive.",
      });
    } catch (emailError) {
      console.error("Verification email error:", emailError);

      return res.status(503).json({
        message:
          "Your account was created, but the verification email could not be sent. Please contact the administrator.",
      });
    }
  }

  // Faculty accounts must be approved by an administrator.
  return res.status(201).json({
    message:
      "Faculty registration submitted successfully. Your account is awaiting approval.",
  });
}

async function sendVerificationEmail({ email, firstName, token }) {
  const appBaseUrl = (
    process.env.APP_BASE_URL ||
    process.env.RENDER_EXTERNAL_URL ||
    "http://localhost:5000"
  ).replace(/\/+$/, "");
  const verificationUrl =
    `${appBaseUrl}/api/auth/verify-email` +
    `?token=${encodeURIComponent(token)}`;

  const hasEmailProvider =
    Boolean(process.env.EMAIL_WEBHOOK_URL) ||
    Boolean(process.env.BREVO_API_KEY) ||
    (Boolean(process.env.EMAIL_USER) && !process.env.EMAIL_USER.includes("example.com"));
  const isDevOrMissingConfig = !hasEmailProvider || process.env.NODE_ENV !== "production";

  if (isDevOrMissingConfig) {
    console.log("------------------------------------------------------------------");
    console.log(`[DEV MODE] Verification URL for ${email}:`);
    console.log(verificationUrl);
    console.log("------------------------------------------------------------------");
  }

  try {
    const mailInfo = await transporter.sendMail({
      from: `"RoomReserve" <${process.env.EMAIL_USER || "noreply@roomreserve.edu"}>`,
      to: email,
      subject: "Verify your RoomReserve account",
      text:
        `Hello ${firstName},\n\n` +
        "Welcome to RoomReserve. Please verify your email address using the link below:\n" +
        `${verificationUrl}\n\n` +
        "This link expires in 60 minutes.\n\n" +
        "If you did not create a RoomReserve account, you can ignore this email.",
      html: `
        <div style="margin:0;padding:32px 16px;background:#f5f0e6;font-family:Arial,Helvetica,sans-serif;color:#1e293b;">
          <div style="max-width:560px;margin:0 auto;background:#fcfaf5;border:1px solid #d8d0c0;border-radius:16px;overflow:hidden;box-shadow:0 10px 28px rgba(13,45,32,.12);">
            <div style="padding:28px 32px;background:#123d2c;color:#ffffff;">
              <div style="font-size:22px;font-weight:700;letter-spacing:.2px;">
                <span style="display:inline-block;margin-right:8px;padding:7px 10px;background:#f5a524;border-radius:8px;color:#1e293b;">R</span>
                Roomly
              </div>
              <p style="margin:18px 0 0;color:#d9ebe0;font-size:14px;line-height:1.5;">
                Every room, every hour, no double bookings.
              </p>
            </div>

            <div style="padding:32px;">
              <p style="margin:0 0 12px;font-size:16px;">Hello ${firstName},</p>
              <h1 style="margin:0 0 14px;color:#0d2d20;font-size:26px;line-height:1.2;">
                Verify your email address
              </h1>
              <p style="margin:0 0 24px;color:#64748b;font-size:15px;line-height:1.6;">
                Welcome to RoomReserve. Confirm your email to activate your account
                and start reserving campus rooms.
              </p>

              <div style="margin:0 0 24px;text-align:center;">
                <a href="${verificationUrl}" style="display:inline-block;padding:13px 22px;background:#166534;border-radius:8px;color:#ffffff;font-size:15px;font-weight:700;text-decoration:none;">
                  Verify My Email
                </a>
              </div>

              <div style="padding:14px 16px;background:#fff8e7;border-left:4px solid #f5a524;border-radius:6px;color:#475569;font-size:13px;line-height:1.5;">
                This verification link expires in <strong>60 minutes</strong>.
              </div>

              <p style="margin:24px 0 0;color:#94a3b8;font-size:12px;line-height:1.5;">
                If you did not create a RoomReserve account, you can safely ignore
                this email.
              </p>
            </div>

            <div style="padding:18px 32px;background:#f1ede4;color:#64748b;font-size:12px;line-height:1.5;text-align:center;">
              RoomReserve · Campus room reservations made simple
            </div>
          </div>
        </div>
      `,
    });

    if (!mailInfo.accepted?.includes(email) || mailInfo.rejected?.includes(email)) {
      throw new Error(
        `SMTP did not accept verification recipient ${email}. ` +
          `Accepted: ${mailInfo.accepted?.join(", ") || "none"}; ` +
          `Rejected: ${mailInfo.rejected?.join(", ") || "none"}`,
      );
    }

    console.log(
      "Verification email accepted by SMTP:",
      mailInfo.messageId,
      "recipient:",
      email,
      "response:",
      mailInfo.response,
    );
  } catch (error) {
    if (!hasEmailProvider || process.env.NODE_ENV !== "production") {
      console.warn("[DEV MODE] Email delivery skipped or unavailable. Verification link logged above.");
      return;
    }
    throw error;
  }
}

async function resendVerification(req, res) {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        message: "Email and password are required.",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    let client;

    try {
      client = await pool.connect();
      const userResult = await client.query(
        `SELECT u.user_id, u.first_name, u.password_hash, r.role_name
         FROM public.users u
         JOIN public.roles r ON r.role_id = u.role_id
         WHERE LOWER(u.email) = $1`,
        [normalizedEmail],
      );

      if (userResult.rows.length === 0) {
        return res.status(200).json({
          message:
            "If an unverified account exists for this email, a verification email will be sent.",
        });
      }

      const user = userResult.rows[0];
      const passwordMatches = await bcrypt.compare(password, user.password_hash);

      if (!passwordMatches || user.role_name.toUpperCase() !== "STUDENT") {
        return res.status(200).json({
          message:
            "If an unverified account exists for this email, a verification email will be sent.",
        });
      }

      const verificationStatus = await client.query(
        `SELECT EXISTS (
           SELECT 1
           FROM public.email_verifications
           WHERE user_id = $1 AND verified_at IS NOT NULL
         ) AS is_verified`,
        [user.user_id],
      );

      if (verificationStatus.rows[0].is_verified) {
        return res.status(409).json({
          message: "This email is already verified. Please log in.",
        });
      }

      const latestToken = await client.query(
        `SELECT created_at
         FROM public.email_verifications
         WHERE user_id = $1
         ORDER BY created_at DESC
         LIMIT 1`,
        [user.user_id],
      );

      if (
        latestToken.rows.length > 0 &&
        Date.now() - new Date(latestToken.rows[0].created_at).getTime() < 60_000
      ) {
        return res.status(429).json({
          message:
            "Please wait at least 60 seconds before requesting another verification email.",
        });
      }

      const token = crypto.randomBytes(32).toString("hex");
      const tokenHash = crypto.createHash("sha256").update(token).digest("hex");

      await client.query(
        `INSERT INTO public.email_verifications
           (user_id, verification_code, expires_at)
         VALUES ($1, $2, NOW() + INTERVAL '60 minutes')`,
        [user.user_id, tokenHash],
      );

      await sendVerificationEmail({
        email: normalizedEmail,
        firstName: user.first_name,
        token,
      });

      return res.status(200).json({
        message:
          "Verification email sent. It may take several minutes to arrive.",
      });
    } catch (error) {
      console.error("Resend verification email error:", error);

      return res.status(503).json({
        message: "The verification email could not be sent. Please try again later.",
      });
    } finally {
      if (client) {
        client.release();
      }
    }
  }

// LOGIN
async function login(req, res) {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({
      message: "Email and password are required.",
    });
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
         u.account_status,
         u.password_hash,
         u.role_id,
         r.role_name,
         uc.college_id,
         uc.department_id,
         COALESCE(uc.is_deleted, FALSE) AS is_deleted,
         c.college_name,
         c.college_code,
         d.department_name,
         d.program_code,
         CASE WHEN sa.user_id IS NOT NULL THEN TRUE ELSE FALSE END AS is_super_admin,
         ca.college_id AS admin_college_id,
         cac.college_name AS admin_college_name,
         cac.college_code AS admin_college_code
       FROM public.users u
       JOIN public.roles r ON r.role_id = u.role_id
       LEFT JOIN public.user_colleges uc ON uc.user_id = u.user_id
       LEFT JOIN public.colleges c ON c.college_id = uc.college_id
       LEFT JOIN public.departments d ON d.department_id = uc.department_id
       LEFT JOIN public.super_admins sa ON sa.user_id = u.user_id
       LEFT JOIN public.college_admins ca ON ca.user_id = u.user_id
       LEFT JOIN public.colleges cac ON cac.college_id = ca.college_id
       WHERE LOWER(u.email) = $1`,
      [email.trim().toLowerCase()],
    );

    if (result.rows.length === 0) {
      return res.status(401).json({
        message: "Invalid email or password.",
      });
    }

    const user = result.rows[0];

    if (user.is_deleted === true) {
      return res.status(401).json({
        message: "Invalid email or password.",
      });
    }

    const passwordMatches = await bcrypt.compare(password, user.password_hash);

    if (!passwordMatches) {
      return res.status(401).json({
        message: "Invalid email or password.",
      });
    }

    if (user.account_status === "SUSPENDED") {
      return res.status(403).json({
        message: "Your account has been suspended. Please contact an administrator.",
      });
    }

    let roleName = user.role_name.toUpperCase();
    if (user.is_super_admin) {
      roleName = "SUPER_ADMIN";
    }

    // Students and faculty must verify their email before logging in.
    if (["STUDENT", "FACULTY"].includes(roleName)) {
      const verificationResult = await pool.query(
        `SELECT EXISTS (
           SELECT 1
           FROM public.email_verifications
           WHERE user_id = $1
             AND verified_at IS NOT NULL
         ) AS is_verified`,
        [user.user_id],
      );

      if (!verificationResult.rows[0].is_verified) {
        return res.status(403).json({
          message: "Please verify your email before logging in.",
        });
      }
    }

    let isApproved = true;
    let ivRecord = null;

    // Institutional verification check for the active semester
    if (["STUDENT", "FACULTY"].includes(roleName)) {
      const institutionalResult = await pool.query(
        `SELECT iv.verification_id, iv.status
         FROM public.institutional_verifications iv
         JOIN public.semesters s ON s.semester_id = iv.semester_id
         WHERE iv.user_id = $1
           AND iv.verification_type = $2
           AND s.is_current = TRUE
         ORDER BY iv.submitted_at DESC
         LIMIT 1`,
        [user.user_id, user.role_name.toUpperCase()],
      );

      ivRecord = institutionalResult.rows[0] || null;
      if (!ivRecord) {
        const { ensureUserInstitutionalVerification } = require("./institutionalVerificationController");
        ivRecord = await ensureUserInstitutionalVerification(pool, user.user_id, roleName);
      }
      isApproved = ivRecord?.status === "APPROVED";
    }

    const resolvedCollegeId = roleName === "SUPER_ADMIN"
      ? null
      : (user.admin_college_id || user.college_id || null);

    // Store user information in the session.
    req.session.user = {
      userId: user.user_id,
      firstName: user.first_name,
      middleName: user.middle_name,
      lastName: user.last_name,
      email: user.email,
      schoolId: user.school_id,
      role: roleName,
      collegeId: resolvedCollegeId,
      departmentId: user.department_id || null,
      collegeName: user.college_name || user.admin_college_name || null,
      collegeCode: user.college_code || user.admin_college_code || null,
      departmentName: user.department_name || null,
      programCode: user.program_code || null,
      isVerified: isApproved || ["ADMIN", "SUPER_ADMIN"].includes(roleName),
      verificationStatus: ivRecord?.status || (["ADMIN", "SUPER_ADMIN"].includes(roleName) ? "APPROVED" : "PENDING"),
      verificationId: ivRecord?.verification_id || null,
    };

    if (roleName === "STUDENT" && !isApproved) {
      return res.status(200).json({
        message: "Login successful. Institutional verification is required before making room reservations.",
        user: req.session.user,
        requiresVerification: true,
      });
    }

    return res.status(200).json({
      message: "Login successful.",
      user: req.session.user,
    });
  } catch (error) {
    console.error("Login error:", error);

    return res.status(500).json({
      message: "Login failed. Please try again.",
    });
  }
}

// VERIFY EMAIL
async function verifyEmail(req, res) {
  const { token } = req.query;

  if (!token) {
    return redirectToVerificationResult(res, "error");
  }

  try {
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");

    const result = await pool.query(
      `UPDATE public.email_verifications
       SET verified_at = NOW()
       WHERE verification_code = $1
         AND expires_at > NOW()
         AND verified_at IS NULL
       RETURNING user_id`,
      [tokenHash],
    );

    if (result.rows.length === 0) {
      return redirectToVerificationResult(res, "error");
    }

    return redirectToVerificationResult(res, "success");
  } catch (error) {
    console.error("Email verification error:", error);

    return redirectToVerificationResult(res, "error");
  }
}

function getFrontendBaseUrl() {
  const firstCorsOrigin = (process.env.CORS_ORIGINS || "").split(",")[0]?.trim();
  return (
    process.env.FRONTEND_URL ||
    process.env.FRONTEND_BASE_URL ||
    firstCorsOrigin ||
    "http://localhost:5173"
  ).replace(/\/+$/, "");
}

function redirectToVerificationResult(res, result) {
  const frontendBaseUrl = getFrontendBaseUrl();
  const verificationUrl = new URL("/login", frontendBaseUrl);

  verificationUrl.searchParams.set("verification", result);
  return res.redirect(303, verificationUrl.toString());
}

// GET CURRENT USER
async function getMe(req, res) {
  if (!req.session || !req.session.user) {
    return res.status(401).json({
      message: "You are not logged in.",
    });
  }

  if (["STUDENT", "FACULTY"].includes(req.session.user.role) && !req.session.user.verificationId) {
    try {
      const { ensureUserInstitutionalVerification } = require("./institutionalVerificationController");
      const iv = await ensureUserInstitutionalVerification(pool, req.session.user.userId, req.session.user.role);
      if (iv) {
        req.session.user.verificationId = iv.verification_id;
        req.session.user.verificationStatus = iv.status;
        req.session.user.isVerified = iv.status === "APPROVED";
      }
    } catch (_) {}
  }

  return res.status(200).json({
    user: req.session.user,
  });
}

// LOGOUT
function logout(req, res) {
  if (!req.session) {
    return res.status(200).json({
      message: "Logged out successfully.",
    });
  }

  req.session.destroy((error) => {
    if (error) {
      console.error("Logout error:", error);

      return res.status(500).json({
        message: "Unable to log out.",
      });
    }

    res.clearCookie("connect.sid");

    return res.status(200).json({
      message: "Logged out successfully.",
    });
  });
}

async function sendPasswordResetEmail({ email, firstName, token }) {
  const frontendBaseUrl = getFrontendBaseUrl();
  const resetUrl = `${frontendBaseUrl}/reset-password?token=${encodeURIComponent(token)}`;

  const hasEmailProvider =
    Boolean(process.env.EMAIL_WEBHOOK_URL) ||
    Boolean(process.env.BREVO_API_KEY) ||
    (Boolean(process.env.EMAIL_USER) && !process.env.EMAIL_USER.includes("example.com"));
  const isDevOrMissingConfig = !hasEmailProvider || process.env.NODE_ENV !== "production";

  if (isDevOrMissingConfig) {
    console.log("------------------------------------------------------------------");
    console.log(`[DEV MODE] Password Reset URL for ${email}:`);
    console.log(resetUrl);
    console.log("------------------------------------------------------------------");
  }

  try {
    const mailInfo = await transporter.sendMail({
      from: `"RoomReserve" <${process.env.EMAIL_USER || "noreply@roomreserve.edu"}>`,
      to: email,
      subject: "Reset your RoomReserve password",
      text:
        `Hello ${firstName || "there"},\n\n` +
        "We received a request to reset your RoomReserve account password.\n" +
        `Click the link below to set a new password:\n${resetUrl}\n\n` +
        "This link expires in 30 minutes.\n\n" +
        "If you did not request a password reset, you can safely ignore this email.",
      html: `
        <div style="margin:0;padding:32px 16px;background:#f5f0e6;font-family:Arial,Helvetica,sans-serif;color:#1e293b;">
          <div style="max-width:560px;margin:0 auto;background:#fcfaf5;border:1px solid #d8d0c0;border-radius:16px;overflow:hidden;box-shadow:0 10px 28px rgba(13,45,32,.12);">
            <div style="padding:28px 32px;background:#123d2c;color:#ffffff;">
              <div style="font-size:22px;font-weight:700;letter-spacing:.2px;">
                <span style="display:inline-block;margin-right:8px;padding:7px 10px;background:#f5a524;border-radius:8px;color:#1e293b;">R</span>
                RoomReserve
              </div>
              <p style="margin:18px 0 0;color:#d9ebe0;font-size:14px;line-height:1.5;">
                Account Security & Password Recovery
              </p>
            </div>

            <div style="padding:32px;">
              <p style="margin:0 0 12px;font-size:16px;">Hello ${firstName || "there"},</p>
              <h1 style="margin:0 0 14px;color:#0d2d20;font-size:24px;line-height:1.2;">
                Password Reset Request
              </h1>
              <p style="margin:0 0 24px;color:#64748b;font-size:15px;line-height:1.6;">
                We received a request to reset the password for your RoomReserve account. Click the button below to choose a new password:
              </p>

              <div style="margin:0 0 24px;text-align:center;">
                <a href="${resetUrl}" style="display:inline-block;padding:13px 22px;background:#166534;border-radius:8px;color:#ffffff;font-size:15px;font-weight:700;text-decoration:none;">
                  Reset Password
                </a>
              </div>

              <div style="padding:14px 16px;background:#fff8e7;border-left:4px solid #f5a524;border-radius:6px;color:#475569;font-size:13px;line-height:1.5;">
                This link is single-use and expires in <strong>30 minutes</strong>.
              </div>

              <p style="margin:24px 0 0;color:#94a3b8;font-size:12px;line-height:1.5;">
                If you did not request a password reset, you can safely ignore this email. Your password will remain unchanged.
              </p>
            </div>

            <div style="padding:18px 32px;background:#f1ede4;color:#64748b;font-size:12px;line-height:1.5;text-align:center;">
              RoomReserve · Campus room reservations made simple
            </div>
          </div>
        </div>
      `,
    });

    return mailInfo;
  } catch (error) {
    if (!hasEmailProvider || process.env.NODE_ENV !== "production") {
      console.warn("[DEV MODE] Email delivery skipped or unavailable. Password reset link logged above.");
      return { accepted: [email], devMode: true };
    }
    throw error;
  }
}

// FORGOT PASSWORD
async function forgotPassword(req, res) {
  const { email } = req.body || {};

  if (!email || typeof email !== "string" || !email.trim()) {
    return res.status(400).json({
      message: "Please provide a valid email address.",
    });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const genericMessage =
    "If an account is associated with this email, a password reset link has been sent.";

  try {
    const userRes = await pool.query(
      `SELECT user_id, first_name, email, account_status
       FROM public.users
       WHERE LOWER(email) = $1`,
      [normalizedEmail]
    );

    if (userRes.rows.length === 0) {
      return res.status(200).json({ message: genericMessage });
    }

    const user = userRes.rows[0];

    if (user.account_status === "SUSPENDED") {
      return res.status(403).json({
        message: "This account has been suspended. Please contact an administrator.",
      });
    }

    // Check cooldown: prevent sending more than once every 60 seconds
    const recentToken = await pool.query(
      `SELECT created_at
       FROM public.password_resets
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 1`,
      [user.user_id]
    );

    if (
      recentToken.rows.length > 0 &&
      Date.now() - new Date(recentToken.rows[0].created_at).getTime() < 60_000
    ) {
      return res.status(429).json({
        message: "Please wait at least 60 seconds before requesting another reset email.",
      });
    }

    const token = crypto.randomBytes(32).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");

    await pool.query(
      `INSERT INTO public.password_resets
         (user_id, reset_token, expires_at)
       VALUES ($1, $2, NOW() + INTERVAL '30 minutes')`,
      [user.user_id, tokenHash]
    );

    try {
      await sendPasswordResetEmail({
        email: user.email,
        firstName: user.first_name,
        token,
      });
    } catch (mailError) {
      console.error("Password reset mail error:", mailError);
    }

    return res.status(200).json({ message: genericMessage });
  } catch (error) {
    console.error("Forgot password error:", error);
    return res.status(500).json({
      message: "Unable to process password reset request. Please try again later.",
    });
  }
}

// RESET PASSWORD
async function resetPassword(req, res) {
  const { token, newPassword } = req.body || {};

  if (!token || typeof token !== "string" || !token.trim()) {
    return res.status(400).json({
      message: "A reset token is required.",
    });
  }

  if (!newPassword || typeof newPassword !== "string" || newPassword.length < 8) {
    return res.status(400).json({
      message: "New password must be at least 8 characters long.",
    });
  }

  const tokenHash = crypto.createHash("sha256").update(token.trim()).digest("hex");
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const tokenRes = await client.query(
      `SELECT pr.reset_id, pr.user_id, u.email
       FROM public.password_resets pr
       JOIN public.users u ON u.user_id = pr.user_id
       WHERE pr.reset_token = $1
         AND pr.expires_at > NOW()
         AND pr.used_at IS NULL
       FOR UPDATE OF pr`,
      [tokenHash]
    );

    if (tokenRes.rowCount === 0) {
      await client.query("ROLLBACK");
      return res.status(400).json({
        message: "The password reset link is invalid, expired, or has already been used.",
      });
    }

    const { reset_id, user_id } = tokenRes.rows[0];

    const passwordHash = await bcrypt.hash(newPassword, 10);

    await client.query(
      `UPDATE public.users
       SET password_hash = $1
       WHERE user_id = $2`,
      [passwordHash, user_id]
    );

    // Mark current reset token as used and invalidate all other pending tokens for this user
    await client.query(
      `UPDATE public.password_resets
       SET used_at = NOW()
       WHERE user_id = $1 AND used_at IS NULL`,
      [user_id]
    );

    await client.query(
      `INSERT INTO public.notifications (user_id, title, message, link)
       VALUES ($1, $2, $3, $4)`,
      [
        user_id,
        "Password changed",
        "Your account password was successfully updated.",
        "/login",
      ]
    );

    await client.query("COMMIT");

    // Invalidate all active sessions for this user across all devices
    await pool.query(
      `DELETE FROM public.session 
       WHERE (sess::jsonb -> 'user' ->> 'userId')::int = $1`,
      [user_id]
    ).catch((err) => console.error("Error invalidating sessions on password reset:", err.message));

    return res.status(200).json({
      message: "Your password has been reset successfully. You can now log in.",
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("Reset password error:", error);
    return res.status(500).json({
      message: "Failed to reset password. Please try again later.",
    });
  } finally {
    client.release();
  }
}

module.exports = {
  register,
  resendVerification,
  login,
  verifyEmail,
  getMe,
  logout,
  forgotPassword,
  resetPassword,
};
