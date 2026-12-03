// Shopify OAuth install flow: /auth starts it, /auth/callback finishes it,
// exchanges the code for a per-shop access token, and registers webhooks.

const crypto = require("node:crypto");
const { setAccessToken } = require("./shopStore");

const { SHOPIFY_API_KEY, SHOPIFY_API_SECRET, HOST, SCOPES = "write_products" } = process.env;

// Shopify signs OAuth callback query params with the api secret; a mismatch means
// the request didn't actually come from Shopify.
function verifyOAuthHmac(query) {
  const { hmac, ...rest } = query;
  if (!hmac) return false;
  const message = Object.keys(rest)
    .sort()
    .map(key => `${key}=${Array.isArray(rest[key]) ? rest[key].join(",") : rest[key]}`)
    .join("&");
  const digest = crypto.createHmac("sha256", SHOPIFY_API_SECRET).update(message).digest("hex");
  return crypto.timingSafeEqual(Buffer.from(digest), Buffer.from(hmac));
}

function isValidShop(shop) {
  return typeof shop === "string" && /^[a-zA-Z0-9][a-zA-Z0-9-]*\.myshopify\.com$/.test(shop);
}

const pendingStates = new Map(); // state -> shop, cleared once used or after 10 min

async function registerWebhooks(shop, accessToken) {
  const topics = ["products/create", "products/update"];
  for (const topic of topics) {
    const res = await fetch(`https://${shop}/admin/api/2025-01/webhooks.json`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-shopify-access-token": accessToken },
      body: JSON.stringify({
        webhook: { topic, address: `${HOST}/webhooks/products`, format: "json" }
      })
    });
    if (!res.ok) {
      console.error(`Failed to register webhook ${topic}: ${res.status} ${await res.text()}`);
    }
  }
}

function auth(req, res) {
  const { shop } = req.query;
  if (!isValidShop(shop)) return res.status(400).send("Missing or invalid ?shop parameter");

  const state = crypto.randomBytes(16).toString("hex");
  pendingStates.set(state, shop);
  setTimeout(() => pendingStates.delete(state), 10 * 60 * 1000);

  const redirectUri = `${HOST}/auth/callback`;
  const authUrl = `https://${shop}/admin/oauth/authorize?client_id=${SHOPIFY_API_KEY}&scope=${SCOPES}&redirect_uri=${encodeURIComponent(redirectUri)}&state=${state}`;
  res.redirect(authUrl);
}

async function authCallback(req, res) {
  const { shop, code, state } = req.query;

  if (!isValidShop(shop)) return res.status(400).send("Invalid shop");
  if (pendingStates.get(state) !== shop) return res.status(403).send("Invalid state");
  if (!verifyOAuthHmac(req.query)) return res.status(403).send("Invalid HMAC");
  pendingStates.delete(state);

  try {
    const tokenRes = await fetch(`https://${shop}/admin/oauth/access_token`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ client_id: SHOPIFY_API_KEY, client_secret: SHOPIFY_API_SECRET, code })
    });
    if (!tokenRes.ok) throw new Error(`Token exchange failed: ${tokenRes.status}`);
    const { access_token } = await tokenRes.json();

    setAccessToken(shop, access_token);
    await registerWebhooks(shop, access_token);

    res.redirect(`https://${shop}/admin/apps`);
  } catch (err) {
    console.error("OAuth callback failed:", err);
    res.status(500).send("Install failed, please try again");
  }
}

module.exports = { auth, authCallback, isValidShop };
