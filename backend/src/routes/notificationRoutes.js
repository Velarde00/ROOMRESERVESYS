const express = require("express");
const {
  getNotifications,
  markNotificationsRead,
} = require("../controllers/notificationController");
const { requireAuth } = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/", requireAuth, getNotifications);
router.post("/read", requireAuth, markNotificationsRead);

module.exports = router;
