const express = require("express");
const {
  getReservationQR,
  checkInWithQR,
  checkOutWithQR,
  getRoomKeys,
  getLateReturns,
} = require("../controllers/qrController");
const { requireAuth, requireAdmin } = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/keys", requireAuth, getRoomKeys);
router.get("/late-returns", requireAdmin, getLateReturns);
router.get("/:id", requireAuth, getReservationQR);
router.post("/checkin", requireAuth, checkInWithQR);
router.post("/checkout", requireAuth, checkOutWithQR);

module.exports = router;
