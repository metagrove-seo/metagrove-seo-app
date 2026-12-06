// Embedded-app authentication. Shopify installs the app itself (scopes live in
// shopify.app.toml). Our screen sends a signed session token; we verify it and
// exchange it for an expiring offline token used by webhooks and background work.

const crypto = require("node:crypto");
const { setTokens, getShop } = require("./shopStore");

function isValidShop(shop) {
  return typeof shop === "string" && /^[a-zA-Z0-9][a-zA-Z0-9-]*\.myshopify\.com$/.test(shop);
}

// Returns the shop domain for a valid session token, otherwise null.
function verifySessionToken(token) {
  const { SHOPIFY_API_KEY, SHOPIFY_API_SECRET } = process.env;
  const [header, payload, signature] = String(token || "").split(".");
  if (!signature || !SHOPIFY_API_SECRET) return null;
  const expected = crypto.createHmac("sha256", SHOPIFY_API_SECRET).update(`${header}.${payload}`).digest("base64url");
  if (expected.length !== signature.length || !crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature))) return null;
  try {
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString());
    const now = Date.now() / 1000;
    if (claims.aud !== SHOPIFY_API_KEY || !(claims.exp > now - 5) || claims.nbf > now + 5) return null;
    const shop = new URL(claims.dest).hostname;
    return isValidShop(shop) ? shop : null;
  } catch {
    return null;
  }
}

async function tokenRequest(shop, params) {
  const res = await fetch(`https://${shop}/admin/oauth/access_token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
    body: new URLSearchParams({
      client_id: process.env.SHOPIFY_API_KEY,
      client_secret: process.env.SHOPIFY_API_SECRET,
      ...params
    }),
    signal: AbortSignal.timeout(15000)
  });
  if (!res.ok) throw new Error(`Token request failed: ${res.status}`);
  const { access_token, refresh_token, expires_in } = await res.json();
  await setTokens(shop, { accessToken: access_token, refreshToken: refresh_token, expiresIn: expires_in });
  return access_token;
}

function exchangeSessionToken(shop, sessionToken) {
  return tokenRequest(shop, {
    grant_type: "urn:ietf:params:oauth:grant-type:token-exchange",
    subject_token: sessionToken,
    subject_token_type: "urn:ietf:params:oauth:token-type:id_token",
    requested_token_type: "urn:shopify:params:oauth:token-type:offline-access-token",
    expiring: "1"
  });
}

const refreshing = new Map(); // refresh tokens rotate, so only one refresh per shop at a time

// A currently valid offline token, or undefined if the shop is unknown.
async function getValidAccessToken(shop) {
  const data = await getShop(shop);
  if (!data) return undefined;
  if (Date.now() < data.expiresAt - 2 * 60 * 1000) return data.accessToken;
  if (!refreshing.has(shop)) {
    refreshing.set(shop, tokenRequest(shop, { grant_type: "refresh_token", refresh_token: data.refreshToken })
      .finally(() => refreshing.delete(shop)));
  }
  return refreshing.get(shop);
}

// Express middleware for the app screen's API calls.
async function requireSession(req, res, next) {
  const token = (req.get("authorization") || "").replace(/^Bearer /, "");
  const shop = verifySessionToken(token);
  if (!shop) {
    res.set("X-Shopify-Retry-Invalid-Session-Request", "1");
    return res.status(401).json({ error: "Your session expired. Reload the page." });
  }
  try {
    let accessToken;
    try { accessToken = await getValidAccessToken(shop); } catch (err) { console.error("refresh failed:", err.message); }
    req.shop = shop;
    req.sessionToken = token;
    req.accessToken = accessToken || await exchangeSessionToken(shop, token);
    next();
  } catch (err) {
    console.error("session setup failed:", err.message);
    res.status(502).json({ error: "Could not connect to your store. Reload the page." });
  }
}

module.exports = { isValidShop, verifySessionToken, exchangeSessionToken, getValidAccessToken, requireSession };
