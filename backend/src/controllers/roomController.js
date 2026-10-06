const pool = require("../../db");

const getRooms = async (req, res) => {
    try {
        const result = await pool.query(
            "SELECT * FROM rooms ORDER BY room_id"
        );

        res.json(result.rows);
    } catch (error) {
        console.error("Error fetching rooms:", error);
        res.status(500).json({
            error: "Failed to fetch rooms"
        });
    }
};

module.exports = {
    getRooms
};
