
const pool = require("../../db");
const bcrypt = require("bcrypt");
const crypto = require("crypto");
const transporter = require("../config/mailer");

// REGISTER
async function register(req, res) {
  const {
    firstName,
    middleName,
    lastName,
    email,
    password,
    role,
  } = req.body;

  // Validate required fields.
  if (!firstName || !lastName || !email || !password || !role) {
    return res.status(400).json({
      message: "Please complete all required fields.",
    });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const normalizedRole = role.trim().toUpperCase();

  if (!["STUDENT", "FACULTY"].includes(normalizedRole)) {
    return res.status(400).json({
      message: "Invalid account type.",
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
      [normalizedRole]
    );

    if (roleResult.rows.length === 0) {
      await client.query("ROLLBACK");

      return res.status(400).json({
        message: "Account role is not configured.",
      });
    }

    const roleId = roleResult.rows[0].role_id;

    // Check whether the email is already registered.
    const existingUser = await client.query(
      `SELECT user_id
       FROM public.users
       WHERE LOWER(email) = $1`,
      [normalizedEmail]
    );

    if (existingUser.rows.length > 0) {
      await client.query("ROLLBACK");

      return res.status(409).json({
        message: "This email address is already registered.",
      });
    }

    // Hash the password before saving it.
    const passwordHash = await bcrypt.hash(password, 10);

    // Create the account.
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
      ]
    );

    userId = userResult.rows[0].user_id;

    // Create a verification token for students.
    if (normalizedRole === "STUDENT") {
      verificationToken = crypto.randomBytes(32).toString("hex");

      // Store the hash, not the original token.
      const tokenHash = crypto
        .createHash("sha256")
        .update(verificationToken)
        .digest("hex");

      await client.query(
        `INSERT INTO public.email_verifications
          (user_id, verification_code, expires_at)
         VALUES ($1, $2, NOW() + INTERVAL '30 minutes')`,
        [userId, tokenHash]
      );
    }

    // Create a faculty approval request.
    if (normalizedRole === "FACULTY") {
      await client.query(
        `INSERT INTO public.faculty_requests (user_id)
         VALUES ($1)`,
        [userId]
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

  // Send the student verification email after committing the account.
  if (verificationToken) {
    try {
      const verificationUrl =
        `${process.env.APP_BASE_URL}/api/auth/verify-email` +
        `?token=${encodeURIComponent(verificationToken)}`;

      await transporter.sendMail({
        from: process.env.EMAIL_USER,
        to: normalizedEmail,
        subject: "Verify your RoomReserve account",
        text:
          `Hello ${firstName},\n\n` +
          `Please verify your email address by opening this link:\n` +
          `${verificationUrl}\n\n` +
          `This link expires in 30 minutes.`,
        html: `
          <p>Hello ${firstName},</p>
          <p>Please verify your email address by clicking the link below:</p>
          <p>
            <a href="${verificationUrl}">Verify My Email</a>
          </p>
          <p>This link expires in 30 minutes.</p>
        `,
      });

      return res.status(201).json({
        message:
          "Registration successful! Please check your email to verify your account.",
      });
    } catch (emailError) {
      console.error("Verification email error:", emailError);

      return res.status(201).json({
        message:
          "Your account was created, but the verification email could not be sent. Please contact the administrator.",
      });
    }
  }

  return res.status(201).json({
    message:
      "Faculty registration submitted successfully. Your account is awaiting approval.",
  });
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
      [email.trim().toLowerCase()]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({
        message: "Invalid email or password.",
      });
    }

    const user = result.rows[0];

    const passwordMatches = await bcrypt.compare(
      password,
      user.password_hash
    );

    if (!passwordMatches) {
      return res.status(401).json({
        message: "Invalid email or password.",
      });
    }

    const roleName = user.role_name.toUpperCase();

    // Require student email verification.
    if (roleName === "STUDENT") {
      const verificationResult = await pool.query(
        `SELECT verified_at
         FROM public.email_verifications
         WHERE user_id = $1
         ORDER BY created_at DESC
         LIMIT 1`,
        [user.user_id]
      );

      if (
        verificationResult.rows.length === 0 ||
        !verificationResult.rows[0].verified_at
      ) {
        return res.status(403).json({
          message: "Please verify your email before logging in.",
        });
      }
    }

    // Check faculty approval.
    if (roleName === "FACULTY") {
      const facultyResult = await pool.query(
        `SELECT status
         FROM public.faculty_requests
         WHERE user_id = $1
         ORDER BY created_at DESC
         LIMIT 1`,
        [user.user_id]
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
    return res.status(400).send("Verification token is missing.");
  }

  try {
    const tokenHash = crypto
      .createHash("sha256")
      .update(token)
      .digest("hex");

    const result = await pool.query(
      `UPDATE public.email_verifications
       SET verified_at = NOW()
       WHERE verification_code = $1
         AND expires_at > NOW()
         AND verified_at IS NULL
       RETURNING user_id`,
      [tokenHash]
    );

    if (result.rows.length === 0) {
      return res
        .status(400)
        .send("This verification link is invalid, expired, or already used.");
    }

    return res
      .status(200)
      .send("Email verified successfully! You can now log in.");
  } catch (error) {
    console.error("Email verification error:", error);

    return res.status(500).send("Unable to verify your email.");
  }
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
