
const express = require("express");

const {
  getRooms,
  createRoom,
  updateRoomStatus,
  updateRoom,
} = require("../controllers/roomController");

const router = express.Router();

router.get("/", getRooms);
router.post("/", createRoom);
router.patch("/:id/status", updateRoomStatus);
router.patch("/:id", updateRoom);

module.exports = router;
