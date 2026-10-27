const express = require("express");
const {
  getNotifications,
  markNotificationsRead,
} = require("../controllers/notificationController");

const router = express.Router();

router.get("/", getNotifications);
router.post("/read", markNotificationsRead);

module.exports = router;
