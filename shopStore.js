// Per-shop access token storage. A flat JSON file is enough pre-launch (single
// process, handful of installs); swap for a real DB before any meaningful scale.

const fs = require("node:fs");
const path = require("node:path");

const DB_PATH = path.join(__dirname, "data", "shops.json");

function load() {
  try {
    return JSON.parse(fs.readFileSync(DB_PATH, "utf8"));
  } catch {
    return {};
  }
}

function save(shops) {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  fs.writeFileSync(DB_PATH, JSON.stringify(shops, null, 2));
}

function setAccessToken(shop, accessToken) {
  const shops = load();
  shops[shop] = { ...shops[shop], accessToken, installedAt: new Date().toISOString() };
  save(shops);
}

function getAccessToken(shop) {
  return load()[shop]?.accessToken;
}

module.exports = { setAccessToken, getAccessToken };
