
const express = require("express");

const {
  getRooms,
  createRoom,
  updateRoomStatus,
} = require("../controllers/roomController");

const router = express.Router();

router.get("/", getRooms);
router.post("/", createRoom);
router.patch("/:id/status", updateRoomStatus);

module.exports = router;
