const express = require("express");
const cors = require("cors");
require("dotenv").config();

const roomRoutes = require("./src/routes/roomRoutes");
const reservationRoutes = require("./src/routes/reservationRoutes");

const app = express();

app.use(cors());
app.use(express.json());

app.get("/", (req, res) => {
    res.json({
        message: "RoomReserve backend is running!"
    });
});

app.use("/api/rooms", roomRoutes);
app.use("/api/reservations", reservationRoutes);

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
