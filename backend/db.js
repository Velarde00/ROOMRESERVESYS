
const { Pool } = require("pg");
require("dotenv").config();

const useSsl = process.env.DB_SSL === "true" || (Boolean(process.env.DATABASE_URL) && process.env.DB_SSL !== "false");
const sslConfig = useSsl ? { rejectUnauthorized: false } : undefined;

const pool = process.env.DATABASE_URL
  ? new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: sslConfig,
    })
  : new Pool({
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT),
      database: process.env.DB_NAME,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      ...(sslConfig ? { ssl: sslConfig } : {}),
    });

module.exports = pool;
