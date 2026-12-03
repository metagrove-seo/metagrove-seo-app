const fs = require("node:fs");
const path = require("node:path");
const DB_PATH = path.join(__dirname, "data", "shops.json");

function load() { try { return JSON.parse(fs.readFileSync(DB_PATH, "utf8")); } catch { return {}; } }
function save(shops) { fs.mkdirSync(path.dirname(DB_PATH), { recursive: true }); fs.writeFileSync(DB_PATH, JSON.stringify(shops, null, 2)); }

function setTokens(shop, { accessToken, refreshToken, expiresIn }) {
  const shops = load();
  shops[shop] = {
    accessToken,
    refreshToken,
    expiresAt: Date.now() + expiresIn * 1000,
    installedAt: shops[shop]?.installedAt || new Date().toISOString()
  };
  save(shops);
}

function getShop(shop) {
  return load()[shop];
}

module.exports = { setTokens, getShop };
