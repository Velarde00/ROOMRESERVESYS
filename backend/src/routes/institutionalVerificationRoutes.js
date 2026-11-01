const express = require("express");
const {
  getInstitutionalVerifications,
  reviewInstitutionalVerification,
} = require("../controllers/institutionalVerificationController");

const router = express.Router();

router.get("/", getInstitutionalVerifications);
router.patch("/:id/review", reviewInstitutionalVerification);

module.exports = router;
