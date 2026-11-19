const express = require("express");
const {
  getInstitutionalVerifications,
  getCurrentUserVerification,
  reviewInstitutionalVerification,
  uploadMiddleware,
  uploadVerificationDocument,
  getVerificationDocuments,
  downloadVerificationDocument,
  deleteVerificationDocument,
} = require("../controllers/institutionalVerificationController");
const { requireAuth, requireAdmin } = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/current", requireAuth, getCurrentUserVerification);
router.get("/me", requireAuth, getCurrentUserVerification);
router.get("/", requireAuth, getInstitutionalVerifications);
router.patch("/:id/review", requireAdmin, reviewInstitutionalVerification);

// Document upload, list, download, and delete
router.post("/:id/documents", requireAuth, uploadMiddleware.single("document"), uploadVerificationDocument);
router.get("/:id/documents", requireAuth, getVerificationDocuments);
router.get("/documents/:documentId", requireAuth, downloadVerificationDocument);
router.delete("/:id/documents/:documentId", requireAuth, deleteVerificationDocument);

module.exports = router;
