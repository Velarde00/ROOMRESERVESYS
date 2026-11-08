const express = require("express");

const {
  getRooms,
  createRoom,
  updateRoomStatus,
  updateRoom,
  getRoomBlackouts,
  createRoomBlackout,
  deleteRoomBlackout,
} = require("../controllers/roomController");
const { requireAdmin } = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/", getRooms);
router.post("/", requireAdmin, createRoom);
router.patch("/:id/status", requireAdmin, updateRoomStatus);
router.patch("/:id", requireAdmin, updateRoom);

// Room Blackouts & Maintenance Schedules
router.get("/:id/blackouts", getRoomBlackouts);
router.post("/:id/blackouts", requireAdmin, createRoomBlackout);
router.delete("/blackouts/:blackoutId", requireAdmin, deleteRoomBlackout);

module.exports = router;
