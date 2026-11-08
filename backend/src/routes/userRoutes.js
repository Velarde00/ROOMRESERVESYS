const express = require("express");
const router = express.Router();

const {
  getUsers,
  updateUserStatus,
  approveFaculty,
  rejectFaculty,
  getMyProfile,
  updateMyProfile,
  changePassword,
} = require("../controllers/userController");
const { requireAuth, requireAdmin } = require("../middleware/authMiddleware");

// Current user profile management
router.get("/me", requireAuth, getMyProfile);
router.patch("/me", requireAuth, updateMyProfile);
router.post("/me/change-password", requireAuth, changePassword);

// Administrator user management
router.get("/", requireAdmin, getUsers);
router.patch("/:id/status", requireAdmin, updateUserStatus);
router.post("/:id/approve", requireAdmin, approveFaculty);
router.post("/:id/reject", requireAdmin, rejectFaculty);

module.exports = router;
