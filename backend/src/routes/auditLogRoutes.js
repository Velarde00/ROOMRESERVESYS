const express = require("express");
const router = express.Router();
const { requireAdmin } = require("../middleware/authMiddleware");
const {
  getAuditLogs,
  getAuditLogById,
} = require("../controllers/auditLogController");

// Administrator audit log routes (Strictly Admin only)
router.get("/", requireAdmin, getAuditLogs);
router.get("/:id", requireAdmin, getAuditLogById);

module.exports = router;
