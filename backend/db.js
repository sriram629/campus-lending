import mysql from "mysql2/promise";
import dotenv from "dotenv";
import { fileURLToPath } from "node:url";

dotenv.config({
  path: fileURLToPath(new URL(".env", import.meta.url)),
  quiet: true,
});
for (const key of ["DB_HOST", "DB_USER", "DB_PASSWORD", "DB_NAME"]) {
  if (process.env[key] === undefined)
    throw new Error(`Missing ${key} in backend/.env`);
}

const db = mysql.createPool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  connectionLimit: Number(process.env.DB_POOL_SIZE || 5),
  maxIdle: 1,
  idleTimeout: 60000,
  ssl: process.env.DB_SSL === "true" ? { rejectUnauthorized: true } : undefined,
  dateStrings: true,
  charset: "utf8mb4",
});
export default db;
