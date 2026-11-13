const express = require("express");
const {
  getPublicColleges,
  getPublicDepartments,
} = require("../controllers/collegeController");

const router = express.Router();

// Public / General College and Department browsing
router.get("/", getPublicColleges);
router.get("/:id/departments", getPublicDepartments);

module.exports = router;
