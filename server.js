const express = require("express");
const { HAS_LLM_KEY } = require("./seoGenerator");
const { verifyWebhook } = require("./verifyWebhook");
const { billingState, createSubscription, cancelSubscription } = require("./billing");
const { deleteShop } = require("./shopStore");
const { pages } = require("./pages");
const { isValidShop, requireSession, exchangeSessionToken } = require("./auth");
const { handleProduct, startBulk, bulkStatus } = require("./jobs");

const app = express();
app.disable("x-powered-by");
// Keep the raw body around for HMAC verification. Product payloads can be large.
app.use(express.json({ limit: "5mb", verify: (req, res, buf) => { req.rawBody = buf; } }));

app.get("/health", (req, res) => res.json({ ok: true, llmEnabled: HAS_LLM_KEY }));

pages(app);

// app/uninstalled and shop/redact remove the stored token. We store no customer data.
async function forgetShop(req, res) {
  const topic = req.get("x-shopify-topic");
  const shop = req.get("x-shopify-shop-domain");
  try {
    if ((topic === "shop/redact" || topic === "app/uninstalled") && isValidShop(shop)) await deleteShop(shop);
    res.status(200).json({ ok: true });
  } catch (err) {
    console.error(`${topic} webhook failed:`, err);
    res.status(500).json({ ok: false });
  }
}
app.post("/webhooks/compliance", verifyWebhook, forgetShop);
app.post("/webhooks/uninstalled", verifyWebhook, forgetShop);

// products/create and products/update: acknowledge first, then work.
app.post("/webhooks/products", verifyWebhook, (req, res) => {
  const shop = req.get("x-shopify-shop-domain");
  res.json({ ok: true });
  if (isValidShop(shop) && req.body?.id) handleProduct(shop, req.body.id);
});

const api = handler => [requireSession, async (req, res) => {
  try {
    try {
      res.json(await handler(req));
    } catch (err) {
      if (!/failed: 401/.test(err.message)) throw err;
      // Stored token was revoked (for example after a reinstall): get a new one.
      req.accessToken = await exchangeSessionToken(req.shop, req.sessionToken);
      res.json(await handler(req));
    }
  } catch (err) {
    console.error(`${req.path} failed:`, err.message);
    res.status(500).json({ error: /public distribution/i.test(err.message)
      ? "Paid plans are not available yet. Please try again later."
      : "Something went wrong. Please try again." });
  }
}];

app.get("/api/status", api(async ({ shop, accessToken }) => {
  const s = await billingState(shop, accessToken);
  return { count: s.count, subscription: s.subscription?.name || null, needed: s.needed.name, allowed: s.allowed, job: bulkStatus(shop) };
}));
app.post("/api/optimize", api(async ({ shop, accessToken }) => {
  if (!(await billingState(shop, accessToken)).allowed) return { started: false };
  startBulk(shop);
  return { started: true };
}));
app.post("/api/subscribe", api(async ({ shop, accessToken, body }) => ({ url: await createSubscription(shop, accessToken, body.plan) })));
app.post("/api/cancel", api(async ({ shop, accessToken }) => { await cancelSubscription(shop, accessToken); return { ok: true }; }));

const port = process.env.PORT || 3000;
if (require.main === module) {
  app.listen(port, () => console.log(`autoseo-shopify listening on :${port} (LLM ${HAS_LLM_KEY ? "ON" : "OFF, using template"})`));
  // The free Render instance sleeps after 15 idle minutes and would miss webhooks.
  const url = process.env.RENDER_EXTERNAL_URL;
  if (url) setInterval(() => fetch(`${url}/health`).catch(() => {}), 10 * 60 * 1000);
}

module.exports = app;
