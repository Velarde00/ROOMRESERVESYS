const pool = require("../../db");
const bcrypt = require("bcrypt");
const crypto = require("crypto");
const transporter = require("../config/mailer");

// REGISTER
async function register(req, res) {
  const { firstName, middleName, lastName, email, password, role } = req.body;

  // Validate required fields.
  if (!firstName || !lastName || !email || !password || !role) {
    return res.status(400).json({
      message: "Please complete all required fields.",
    });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const normalizedRole = role.trim().toUpperCase();

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (!emailRegex.test(normalizedEmail)) {
    return res.status(400).json({
      message: "Please provide a valid email address.",
    });
  }

 if (normalizedRole !== "STUDENT") {
  return res.status(403).json({
    message:
      "Faculty accounts must be created or approved through an administrator.",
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

      // This resend process applies only to student accounts.
      if (normalizedRole !== "STUDENT") {
        await client.query("ROLLBACK");

        return res.status(409).json({
          message:
            "This faculty account is already registered. Please contact the administrator if you need assistance.",
        });
      }

      // Check whether the student's email has already been verified.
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
         VALUES ($1, $2, NOW() + INTERVAL '30 minutes')`,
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

    // Hash the password before saving a new account.
    const passwordHash = await bcrypt.hash(password, 10);

    // Create the new account.
    const userResult = await client.query(
      `INSERT INTO public.users
         (first_name, middle_name, last_name, email, password_hash, role_id)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING user_id`,
      [
        firstName.trim(),
        middleName ? middleName.trim() : null,
        lastName.trim(),
        normalizedEmail,
        passwordHash,
        roleId,
      ],
    );

    userId = userResult.rows[0].user_id;

    // Create a verification token for students.
    if (normalizedRole === "STUDENT") {
      verificationToken = crypto.randomBytes(32).toString("hex");

      const tokenHash = crypto
        .createHash("sha256")
        .update(verificationToken)
        .digest("hex");

      await client.query(
        `INSERT INTO public.email_verifications
           (user_id, verification_code, expires_at)
         VALUES ($1, $2, NOW() + INTERVAL '30 minutes')`,
        [userId, tokenHash],
      );
    }

    // Create a faculty approval request.
    if (normalizedRole === "FACULTY") {
      await client.query(
        `INSERT INTO public.faculty_requests (user_id)
         VALUES ($1)`,
        [userId],
      );
    }

    await client.query("COMMIT");
  } catch (error) {
    if (client) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        console.error("Rollback error:", rollbackError.message);
      }
    }

    console.error("Registration error:", error);

    if (error.code === "23505") {
      return res.status(409).json({
        message: "This email address or account is already registered.",
      });
    }

    const response = {
      message: "Registration failed. Please try again.",
    };

    // Development diagnostics only.
    if (process.env.NODE_ENV !== "production") {
      response.debug = error.message;
      response.code = error.code || null;
    }

    return res.status(500).json(response);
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
          "Registration successful! Please check your email to verify your account.",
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
  const verificationUrl =
    `${process.env.APP_BASE_URL}/api/auth/verify-email` +
    `?token=${encodeURIComponent(token)}`;

  const mailInfo = await transporter.sendMail({
    from: `"RoomReserve" <${process.env.EMAIL_USER}>`,
    to: email,
    subject: "Verify your RoomReserve account",
    text:
      `Hello ${firstName},\n\n` +
      "Please verify your email address using the link below:\n" +
      `${verificationUrl}\n\n` +
      "This link expires in 30 minutes.",
    html: `
      <p>Hello ${firstName},</p>
      <p>Please verify your email address using the link below:</p>
      <p><a href="${verificationUrl}">Verify My Email</a></p>
      <p>This link expires in 30 minutes.</p>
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
         u.password_hash,
         u.role_id,
         r.role_name
       FROM public.users u
       JOIN public.roles r ON r.role_id = u.role_id
       WHERE LOWER(u.email) = $1`,
      [email.trim().toLowerCase()],
    );

    if (result.rows.length === 0) {
      return res.status(401).json({
        message: "Invalid email or password.",
      });
    }

    const user = result.rows[0];

    const passwordMatches = await bcrypt.compare(password, user.password_hash);

    if (!passwordMatches) {
      return res.status(401).json({
        message: "Invalid email or password.",
      });
    }

    const roleName = user.role_name.toUpperCase();

    // Students must verify their email before logging in.
    if (roleName === "STUDENT") {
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

    // Faculty accounts must be approved.
    if (roleName === "FACULTY") {
      const facultyResult = await pool.query(
        `SELECT status
         FROM public.faculty_requests
         WHERE user_id = $1
         ORDER BY created_at DESC
         LIMIT 1`,
        [user.user_id],
      );

      if (
        facultyResult.rows.length === 0 ||
        facultyResult.rows[0].status !== "APPROVED"
      ) {
        return res.status(403).json({
          message: "Your faculty account is awaiting approval.",
        });
      }
    }

    // Store user information in the session.
    req.session.user = {
      userId: user.user_id,
      firstName: user.first_name,
      middleName: user.middle_name,
      lastName: user.last_name,
      email: user.email,
      role: roleName,
    };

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

function redirectToVerificationResult(res, result) {
  const frontendBaseUrl =
    process.env.FRONTEND_BASE_URL || "http://localhost:5173";
  const verificationUrl = new URL("/login", frontendBaseUrl);

  verificationUrl.searchParams.set("verification", result);
  return res.redirect(303, verificationUrl.toString());
}

// GET CURRENT USER
function getMe(req, res) {
  if (!req.session || !req.session.user) {
    return res.status(401).json({
      message: "You are not logged in.",
    });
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

module.exports = {
  register,
  login,
  verifyEmail,
  getMe,
  logout,
};
