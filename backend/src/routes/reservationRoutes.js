const express = require("express");

const {
    createReservation,
    getReservations,
    getReservationById,
    approveReservation
} = require("../controllers/reservationController");

const router = express.Router();

router.get("/", getReservations);
router.get("/:id", getReservationById);

router.post("/", createReservation);
router.post("/:id/approve", approveReservation);

module.exports = router;
