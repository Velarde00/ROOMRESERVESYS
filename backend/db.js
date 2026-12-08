
const { Pool } = require("pg");
require("dotenv").config();

const useSsl = process.env.DB_SSL === "true" || (Boolean(process.env.DATABASE_URL) && process.env.DB_SSL !== "false");
const sslConfig = useSsl ? { rejectUnauthorized: false } : undefined;
const appTimezone = (process.env.APP_TIMEZONE || "Asia/Manila").replace(/[^A-Za-z0-9_/+:-]/g, "");

const pool = process.env.DATABASE_URL
  ? new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: sslConfig,
      options: `-c timezone=${appTimezone}`,
    })
  : new Pool({
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT),
      database: process.env.DB_NAME,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      options: `-c timezone=${appTimezone}`,
      ...(sslConfig ? { ssl: sslConfig } : {}),
    });

module.exports = pool;
