const express = require("express");
const {
  getEntityHistoryHandler,
  restoreEntity,
} = require("../controllers/collegeController");
const { requireAdmin } = require("../middleware/authMiddleware");

const router = express.Router();

// Entity history and soft-delete restore (accessible to administrators)
router.get("/", requireAdmin, getEntityHistoryHandler);
router.post("/restore", requireAdmin, restoreEntity);

module.exports = router;
