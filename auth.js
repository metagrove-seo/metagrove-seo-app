// Shopify OAuth install flow: /auth starts it, /auth/callback finishes it,
// exchanges the code for a per-shop expiring access token, and registers webhooks.
// As of 2026, the Admin API rejects non-expiring offline tokens, so the code
// exchange requests `expiring=1` and stores the refresh token alongside it.

const crypto = require("node:crypto");
const { setTokens, getShop } = require("./shopStore");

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
  const topics = {
    PRODUCTS_CREATE: "/webhooks/products",
    PRODUCTS_UPDATE: "/webhooks/products",
    APP_UNINSTALLED: "/webhooks/uninstalled"
  };
  const query = `mutation($topic: WebhookSubscriptionTopic!, $sub: WebhookSubscriptionInput!) {
    webhookSubscriptionCreate(topic: $topic, webhookSubscription: $sub) { userErrors { message } }
  }`;
  for (const [topic, path] of Object.entries(topics)) {
    const res = await fetch(`https://${shop}/admin/api/2026-10/graphql.json`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-shopify-access-token": accessToken },
      body: JSON.stringify({ query, variables: { topic, sub: { uri: `${HOST}${path}` } } })
    });
    const json = res.ok ? await res.json() : null;
    const errors = json?.errors || json?.data?.webhookSubscriptionCreate?.userErrors;
    if (!res.ok || errors?.length) {
      console.error(`Failed to register webhook ${topic}: ${res.status} ${JSON.stringify(errors || [])}`);
    }
  }
}

async function refreshAccessToken(shop, refreshToken) {
  const res = await fetch(`https://${shop}/admin/oauth/access_token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: SHOPIFY_API_KEY,
      client_secret: SHOPIFY_API_SECRET,
      grant_type: "refresh_token",
      refresh_token: refreshToken
    })
  });
  if (!res.ok) throw new Error(`Token refresh failed: ${res.status}`);
  const { access_token, refresh_token, expires_in } = await res.json();
  await setTokens(shop, { accessToken: access_token, refreshToken: refresh_token, expiresIn: expires_in });
  return access_token;
}

// Returns a currently-valid access token for the shop, refreshing it first if
// it's expired or about to (tokens are good for 1 hour).
async function getValidAccessToken(shop) {
  const data = await getShop(shop);
  if (!data) return undefined;
  if (Date.now() > data.expiresAt - 2 * 60 * 1000) {
    return refreshAccessToken(shop, data.refreshToken);
  }
  return data.accessToken;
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
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: SHOPIFY_API_KEY,
        client_secret: SHOPIFY_API_SECRET,
        code,
        expiring: "1"
      })
    });
    if (!tokenRes.ok) throw new Error(`Token exchange failed: ${tokenRes.status}`);
    const { access_token, refresh_token, expires_in } = await tokenRes.json();

    await setTokens(shop, { accessToken: access_token, refreshToken: refresh_token, expiresIn: expires_in });
    await registerWebhooks(shop, access_token);

    res.redirect(`https://${shop}/admin/apps`);
  } catch (err) {
    console.error("OAuth callback failed:", err);
    res.status(500).send("Install failed, please try again");
  }
}

module.exports = { auth, authCallback, isValidShop, getValidAccessToken };
