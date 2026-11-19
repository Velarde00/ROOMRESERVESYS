const express = require("express");

const {
  createReservation,
  getReservations,
  getReservationById,
  getReservationAvailability,
  approveReservation,
  rejectReservation,
  cancelReservation,
  getReservationSuggestions,
  bookReservationSuggestion,
  getReservationHistory,
  getReservationReports,
} = require("../controllers/reservationController");
const {
  getReservationQR,
  checkInWithQR,
  checkOutWithQR,
} = require("../controllers/qrController");
const { requireAuth, requireAdmin } = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/availability", getReservationAvailability);
router.get("/reports/summary", requireAdmin, getReservationReports);
router.get("/", requireAuth, getReservations);
router.get("/:id", requireAuth, getReservationById);
router.get("/:id/qr", requireAuth, getReservationQR);
router.get("/:id/history", requireAuth, getReservationHistory);

router.post("/", requireAuth, createReservation);
router.post("/:id/approve", requireAdmin, approveReservation);
router.post("/:id/reject", requireAdmin, rejectReservation);
router.post("/:id/cancel", requireAuth, cancelReservation);
router.post("/:id/checkin", requireAuth, checkInWithQR);
router.post("/:id/checkout", requireAuth, checkOutWithQR);
router.get("/:id/suggestions", requireAuth, getReservationSuggestions);
router.post("/suggestions/:suggestionId/book", requireAuth, bookReservationSuggestion);

module.exports = router;
