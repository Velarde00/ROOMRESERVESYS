const express = require("express");

const {
  getRooms,
  createRoom,
  updateRoomStatus,
  updateRoom,
} = require("../controllers/roomController");
const { requireAdmin } = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/", getRooms);
router.post("/", requireAdmin, createRoom);
router.patch("/:id/status", requireAdmin, updateRoomStatus);
router.patch("/:id", requireAdmin, updateRoom);

module.exports = router;
