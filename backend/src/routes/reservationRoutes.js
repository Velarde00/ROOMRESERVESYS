const express = require("express");

const {
    createReservation,
    getReservations,
    getReservationById,
    getReservationAvailability,
    approveReservation,
    rejectReservation,
    cancelReservation,
} = require("../controllers/reservationController");

const router = express.Router();

router.get("/", getReservations);
router.get("/availability", getReservationAvailability);
router.get("/:id", getReservationById);

router.post("/", createReservation);
router.post("/:id/approve", approveReservation);
router.post("/:id/reject", rejectReservation);
router.post("/:id/cancel", cancelReservation);

module.exports = router;
