const express = require("express");
const {
    createReservation,
    getReservations,
    getReservationById
} = require("../controllers/reservationController");

const router = express.Router();

router.get("/", getReservations);
router.get("/:id", getReservationById);
router.post("/", createReservation);

module.exports = router;