const express = require("express");

const {
  getRooms,
  createRoom,
  updateRoomStatus,
  updateRoom,
  deleteRoom,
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
router.delete("/:id", requireAdmin, deleteRoom);

// Room Blackouts & Maintenance Schedules
router.get("/:id/blackouts", getRoomBlackouts);
router.post("/:id/blackouts", requireAdmin, createRoomBlackout);
router.delete("/blackouts/:blackoutId", requireAdmin, deleteRoomBlackout);

module.exports = router;
