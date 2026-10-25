
const express = require("express");
const router = express.Router();

const {
  getUsers,
  updateUserStatus,
  approveFaculty,
} = require("../controllers/userController");

router.get("/", getUsers);
router.patch("/:id/status", updateUserStatus);
router.post("/:id/approve", approveFaculty);

module.exports = router;
