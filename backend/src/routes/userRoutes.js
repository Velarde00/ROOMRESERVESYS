
const express = require("express");
const router = express.Router();

const {
  getUsers,
  updateUserStatus,
  approveFaculty,
  rejectFaculty,
} = require("../controllers/userController");

router.get("/", getUsers);
router.patch("/:id/status", updateUserStatus);
router.post("/:id/approve", approveFaculty);
router.post("/:id/reject", rejectFaculty);

module.exports = router;
