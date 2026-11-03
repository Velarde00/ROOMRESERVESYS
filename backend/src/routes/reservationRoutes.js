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
} = require("../controllers/reservationController");

const router = express.Router();

router.get("/", getReservations);
router.get("/availability", getReservationAvailability);
router.get("/:id", getReservationById);

router.post("/", createReservation);
router.post("/:id/approve", approveReservation);
router.post("/:id/reject", rejectReservation);
router.post("/:id/cancel", cancelReservation);
router.get("/:id/suggestions", getReservationSuggestions);
router.post("/suggestions/:suggestionId/book", bookReservationSuggestion);

module.exports = router;
