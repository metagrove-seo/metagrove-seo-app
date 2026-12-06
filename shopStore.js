const fs = require("node:fs");
const path = require("node:path");
const DB_PATH = path.join(__dirname, "data", "shops.json");

// Postgres when DATABASE_URL is set (persistent on Render), JSON file otherwise.
let pool;
let ready;
function getPool() {
  if (!process.env.DATABASE_URL) return null;
  if (!pool) {
    const { Pool } = require("pg");
    pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false }, max: 3 });
    // Neon closes idle connections; without this handler that crashes the server.
    pool.on("error", err => console.error("database connection error:", err.message));
    ready = pool.query(`CREATE TABLE IF NOT EXISTS shops (
      shop TEXT PRIMARY KEY,
      access_token TEXT NOT NULL,
      refresh_token TEXT,
      expires_at BIGINT NOT NULL,
      installed_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`);
    // If the first connection fails, start over on the next request.
    ready.catch(err => { console.error("database setup failed:", err.message); pool = undefined; });
  }
  return pool;
}

function load() { try { return JSON.parse(fs.readFileSync(DB_PATH, "utf8")); } catch { return {}; } }
function save(shops) { fs.mkdirSync(path.dirname(DB_PATH), { recursive: true }); fs.writeFileSync(DB_PATH, JSON.stringify(shops, null, 2)); }

async function setTokens(shop, { accessToken, refreshToken, expiresIn }) {
  const expiresAt = Date.now() + expiresIn * 1000;
  const p = getPool();
  if (p) {
    await ready;
    await p.query(
      `INSERT INTO shops (shop, access_token, refresh_token, expires_at) VALUES ($1,$2,$3,$4)
       ON CONFLICT (shop) DO UPDATE SET access_token=$2, refresh_token=$3, expires_at=$4`,
      [shop, accessToken, refreshToken, expiresAt]
    );
    return;
  }
  const shops = load();
  shops[shop] = { accessToken, refreshToken, expiresAt, installedAt: shops[shop]?.installedAt || new Date().toISOString() };
  save(shops);
}

async function getShop(shop) {
  const p = getPool();
  if (p) {
    await ready;
    const { rows } = await p.query("SELECT * FROM shops WHERE shop=$1", [shop]);
    if (!rows[0]) return undefined;
    const r = rows[0];
    return { accessToken: r.access_token, refreshToken: r.refresh_token, expiresAt: Number(r.expires_at), installedAt: r.installed_at };
  }
  return load()[shop];
}

async function deleteShop(shop) {
  const p = getPool();
  if (p) { await ready; await p.query("DELETE FROM shops WHERE shop=$1", [shop]); return; }
  const shops = load();
  delete shops[shop];
  save(shops);
}

module.exports = { setTokens, getShop, deleteShop };
