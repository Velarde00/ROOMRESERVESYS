
const pool = require("./db");

async function testConnection() {
    try {
        const result = await pool.query(`
            SELECT
                current_database() AS database_name,
                current_user AS username,
                COUNT(*) AS table_count
            FROM information_schema.tables
            WHERE table_schema = 'public'
              AND table_type = 'BASE TABLE'
        `);

        console.log("Database connection successful!");
        console.log(result.rows[0]);
    } catch (error) {
        console.error("Database connection failed:", error.message);
    } finally {
        await pool.end();
    }
}

testConnection();
