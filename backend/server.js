
const express = require("express");
const cors = require("cors");
const session = require("express-session");
const path = require("path");

// Load environment variables from backend/.env
require("dotenv").config({
  path: path.join(__dirname, ".env"),
});

// Check that the session secret exists
if (!process.env.SESSION_SECRET) {
  throw new Error(
    "SESSION_SECRET is missing. Check that backend/.env exists and contains SESSION_SECRET."
  );
}

// Import routes
const authRoutes = require("./src/routes/authRoutes");
const roomRoutes = require("./src/routes/roomRoutes");
const reservationRoutes = require("./src/routes/reservationRoutes");

const app = express();

// Allow requests from your React frontend
app.use(
  cors({
    origin: "http://localhost:5174",
    credentials: true,
  })
);

// Parse JSON request bodies
app.use(express.json());

// Configure login sessions
app.use(
  session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: false, // For local development only
      maxAge: 60 * 60 * 1000, // 1 hour
    },
  })
);

// Test route
app.get("/", (req, res) => {
  res.json({
    message: "RoomReserve backend is running!",
  });
});

// Authentication routes
app.use("/api/auth", authRoutes);

// Room routes
app.use("/api/rooms", roomRoutes);

// Reservation routes
app.use("/api/reservations", reservationRoutes);

// Start the backend server
const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log("Session secret loaded:", Boolean(process.env.SESSION_SECRET));
  console.log(`Server running on port ${PORT}`);
});
