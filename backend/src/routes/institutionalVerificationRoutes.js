const express = require("express");
const {
  getInstitutionalVerifications,
  reviewInstitutionalVerification,
  uploadMiddleware,
  uploadVerificationDocument,
  getVerificationDocuments,
  downloadVerificationDocument,
} = require("../controllers/institutionalVerificationController");
const { requireAuth, requireAdmin } = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/", requireAdmin, getInstitutionalVerifications);
router.patch("/:id/review", requireAdmin, reviewInstitutionalVerification);

// Document upload, list and download
router.post("/:id/documents", requireAuth, uploadMiddleware.single("document"), uploadVerificationDocument);
router.get("/:id/documents", requireAuth, getVerificationDocuments);
router.get("/documents/:documentId", requireAuth, downloadVerificationDocument);

module.exports = router;
