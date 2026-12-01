
const express = require("express");
const cors = require("cors");
const session = require("express-session");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const pgSession = require("connect-pg-simple")(session);
require("dotenv").config();

const pool = require("./db");
const { mapDbError } = require("./src/middleware/dbErrorMapper");

// Fail fast in production if SESSION_SECRET is missing or using default fallback
if (process.env.NODE_ENV === "production" && (!process.env.SESSION_SECRET || process.env.SESSION_SECRET === "temporary-development-secret-change-me")) {
  console.error("FATAL CONFIGURATION ERROR: SESSION_SECRET must be set to a secure, unique secret in production.");
  process.exit(1);
}

console.log("Starting RoomReserve backend...");

const roomRoutes = require("./src/routes/roomRoutes");
const reservationRoutes = require("./src/routes/reservationRoutes");
const authRoutes = require("./src/routes/authRoutes");
const userRoutes = require("./src/routes/userRoutes");
const notificationRoutes = require("./src/routes/notificationRoutes");
const institutionalVerificationRoutes = require("./src/routes/institutionalVerificationRoutes");
const semesterRoutes = require("./src/routes/semesterRoutes");
const auditLogRoutes = require("./src/routes/auditLogRoutes");
const collegeRoutes = require("./src/routes/collegeRoutes");
const superAdminRoutes = require("./src/routes/superAdminRoutes");
const historyRoutes = require("./src/routes/historyRoutes");
const qrRoutes = require("./src/routes/qrRoutes");
const { syncCompletedReservations } = require("./src/services/reservationLifecycleService");

const app = express();
const PORT = Number(process.env.PORT) || 5000;

if (process.env.NODE_ENV === "production" || process.env.TRUST_PROXY === "true") {
  app.set("trust proxy", 1);
}

const defaultOrigins = [
  "http://localhost:5173",
  "http://localhost:5174",
  "http://127.0.0.1:5173",
  "http://127.0.0.1:5174",
];
const allowedOrigins = (
  process.env.CORS_ORIGINS
    ? process.env.CORS_ORIGINS.split(",")
    : defaultOrigins
).map((origin) => origin.trim()).filter(Boolean);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
  })
);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      console.warn("Blocked CORS origin:", origin);
      return callback(null, false);
    },
    credentials: true,
  })
);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use((req, res, next) => {
  console.log(
    new Date().toISOString(),
    req.method,
    req.url,
    "Origin:",
    req.headers.origin || "none"
  );
  next();
});

app.use(
  session({
    store: new pgSession({
      pool,
      tableName: "session",
      pruneSessionInterval: 60 * 15, // Automatically prune expired sessions every 15 minutes
    }),
    name: "connect.sid",
    secret:
      process.env.SESSION_SECRET ||
      "temporary-development-secret-change-me",
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite:
        process.env.COOKIE_SAMESITE ||
        (process.env.NODE_ENV === "production" ? "none" : "lax"),
      maxAge: 24 * 60 * 60 * 1000,
    },
  })
);

// Rate limiters for authentication and sensitive operations
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 30, // 30 attempts per 15 minutes
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message: "Too many authentication requests from this IP. Please try again after 15 minutes.",
  },
});

const passwordResetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message: "Too many password reset attempts. Please try again later.",
  },
});

const uploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message: "Too many upload requests. Please wait before uploading more files.",
  },
});

const reservationCreationLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message: "Too many reservation requests in a short time. Please slow down.",
  },
});

app.use("/api/auth/login", authLimiter);
app.use("/api/auth/register", authLimiter);
app.use("/api/auth/forgot-password", passwordResetLimiter);
app.use("/api/auth/reset-password", passwordResetLimiter);
app.use("/api/auth/resend-verification", authLimiter);
app.use("/api/auth/verify-email", authLimiter);
app.use("/api/institutional-verifications/:id/documents", uploadLimiter);
app.post("/api/reservations", reservationCreationLimiter);

app.get("/", (req, res) => {
  res.status(200).json({
    message: "RoomReserve backend is running!",
  });
});

app.get("/health", async (req, res) => {
  try {
    const db = require("./db");
    const dbRes = await db.query("SELECT 1 AS ok, CURRENT_TIMESTAMP AS db_time");
    return res.status(200).json({
      status: "healthy",
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
      database: dbRes.rows[0]?.ok === 1 ? "connected" : "unknown",
      dbTime: dbRes.rows[0]?.db_time,
    });
  } catch (error) {
    return res.status(503).json({
      status: "degraded",
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
      database: "disconnected",
      error: error.message,
    });
  }
});

app.use("/api/rooms", roomRoutes);
app.use("/api/reservations", reservationRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/institutional-verifications", institutionalVerificationRoutes);
app.use("/api/semesters", semesterRoutes);
app.use("/api/admin/audit-logs", auditLogRoutes);
app.use("/api/colleges", collegeRoutes);
app.use("/api/super-admin", superAdminRoutes);
app.use("/api/history", historyRoutes);
app.use("/api/qr", qrRoutes);

app.use((req, res) => {
  res.status(404).json({
    message: "API route not found.",
  });
});

app.use((err, req, res, next) => {
  console.error("Request error:", err.stack || err.message);

  if (res.headersSent) {
    return next(err);
  }

  // Handle Multer upload errors cleanly
  if (err.name === "MulterError") {
    return res.status(400).json({
      error: `File upload error: ${err.message}`,
      message: `File upload error: ${err.message}`,
      code: err.code,
    });
  }

  const mapped = mapDbError(err);
  if (mapped) {
    return res.status(mapped.status).json({
      error: mapped.error,
      message: mapped.error,
      code: err.code,
    });
  }

  res.status(err.status || 500).json({
    message: err.message || "An unexpected server error occurred.",
  });
});

const server = app.listen(PORT, "0.0.0.0", () => {
  console.log("Server running on port", PORT);
  console.log("Local URL: http://localhost:" + PORT);
});

const completionInterval = setInterval(async () => {
  try {
    const completedCount = await syncCompletedReservations(require("./db"));
    if (completedCount > 0) {
      console.log(`Marked ${completedCount} reservation(s) as DONE.`);
    }
  } catch (error) {
    console.error("Reservation completion job failed:", error);
  }
}, 60_000);

completionInterval.unref();

server.on("error", (err) => {
  console.error("SERVER LISTEN ERROR:", err.code, err.message);
});

server.on("close", () => {
  console.error("HTTP SERVER CLOSED.");
});

process.on("uncaughtException", (err) => {
  console.error("UNCAUGHT EXCEPTION:", err.stack || err);
});

process.on("unhandledRejection", (reason) => {
  console.error("UNHANDLED REJECTION:", reason);
});

process.on("exit", (code) => {
  console.error("Node.js process exiting with code:", code);
});

module.exports = app;
module.exports.server = server;
