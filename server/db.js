// Tiny database helper (node-postgres). Same idea as the old db.py.
const { Pool, types } = require("pg");

// Return DATE / TIMESTAMP as plain strings (no timezone shifting) and COUNT/SUM as numbers.
types.setTypeParser(1082, (v) => v);
types.setTypeParser(1114, (v) => v);
types.setTypeParser(20, (v) => parseInt(v, 10));

const pool = new Pool(
  process.env.DATABASE_URL
    ? { connectionString: process.env.DATABASE_URL }
    : {
        host: process.env.DB_HOST || "127.0.0.1",
        port: Number(process.env.DB_PORT || 5432),
        user: process.env.DB_USER || "postgres",
        password: process.env.DB_PASSWORD || "",
        database: process.env.DB_NAME || "bloodbridge",
      }
);

// Without this handler an idle connection dropped by PostgreSQL (restart, sleep, network) crashes Node.
pool.on("error", (err) => console.error("[db] idle connection error:", err.message));

// Run any SQL, return the rows. Database errors (trigger / constraint messages) get a readable message.
async function run(sql, params = []) {
  try {
    const result = await pool.query(sql, params);
    return result.rows;
  } catch (err) {
    if (err && err.code && String(err.code).length === 5) {
      const e = new Error(err.message + (err.detail ? " (" + err.detail + ")" : ""));
      e.isDb = true;
      e.pgCode = err.code;
      throw e;
    }
    throw err;
  }
}

const q = run; // many rows
async function q1(sql, params) { // one row or null
  const rows = await run(sql, params);
  return rows[0] || null;
}

// Called at start-up: connects, makes sure the Firebase link column exists, and explains problems clearly.
async function checkDatabase() {
  const where = process.env.DATABASE_URL ? "DATABASE_URL" : `${pool.options.host}:${pool.options.port}/${pool.options.database}`;
  try {
    await pool.query("SELECT 1");
  } catch (err) {
    const hint = {
      ECONNREFUSED: "PostgreSQL is not running (or the host/port is wrong). Start PostgreSQL and check DB_HOST / DB_PORT in server/.env.",
      "28P01": "Wrong database user or password. Check DB_USER / DB_PASSWORD in server/.env.",
      "3D000": `Database "${pool.options.database}" does not exist. Create it (CREATE DATABASE ${pool.options.database};) and run database/00_run_all.sql, or set DB_NAME in server/.env to your existing database.`,
    }[err.code] || err.message;
    throw new Error(`Cannot connect to PostgreSQL (${where}): ${hint}`);
  }
  try {
    // Additive and idempotent: older databases created before Firebase support get the column automatically.
    await pool.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS firebase_uid VARCHAR(128)");
    await pool.query("CREATE UNIQUE INDEX IF NOT EXISTS uq_users_firebase_uid ON users(firebase_uid) WHERE firebase_uid IS NOT NULL");
    await pool.query("SELECT 1 FROM donors, hospitals, blood_requests LIMIT 1");
  } catch (err) {
    if (err.code === "42P01" || err.code === "42501" && /users/.test(err.message))
      throw new Error(`Connected to PostgreSQL (${where}) but the BloodBridge tables are missing. Run: psql -U postgres -d ${pool.options.database} -f database/00_run_all.sql`);
    throw new Error(`PostgreSQL database check failed (${where}): ${err.message}`);
  }
}

module.exports = { run, q, q1, checkDatabase, pool };
