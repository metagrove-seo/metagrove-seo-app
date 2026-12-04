const express = require("express");
const { generateSeo, HAS_LLM_KEY } = require("./seoGenerator");
const { writeSeoToProduct } = require("./shopifyClient");
const { verifyWebhook } = require("./verifyWebhook");
const { billingRoute, isAllowed } = require("./billing");
const { deleteShop } = require("./shopStore");
const { pages } = require("./pages");
const { auth, authCallback, isValidShop, getValidAccessToken } = require("./auth");

const app = express();
// Keep the raw body around for HMAC verification before express.json parses it.
app.use(express.json({ limit: "1mb", verify: (req, res, buf) => { req.rawBody = buf; } }));

app.get("/health", (req, res) => {
  res.json({ ok: true, llmEnabled: HAS_LLM_KEY });
});

pages(app);

// Mandatory privacy webhooks (customers/data_request, customers/redact, shop/redact).
// We store no customer data; shop/redact (48h after uninstall) removes the shop's token.
app.post("/webhooks/compliance", verifyWebhook, async (req, res) => {
  const topic = req.get("x-shopify-topic");
  const shop = req.get("x-shopify-shop-domain");
  try {
    if (topic === "shop/redact" && isValidShop(shop)) await deleteShop(shop);
    res.status(200).json({ ok: true });
  } catch (err) {
    console.error("compliance webhook failed:", err);
    res.status(500).json({ ok: false });
  }
});

// app/uninstalled: drop the token immediately.
app.post("/webhooks/uninstalled", verifyWebhook, async (req, res) => {
  const shop = req.get("x-shopify-shop-domain");
  try {
    if (isValidShop(shop)) await deleteShop(shop);
    res.status(200).json({ ok: true });
  } catch (err) {
    console.error("uninstall webhook failed:", err);
    res.status(500).json({ ok: false });
  }
});

app.get("/auth", auth);
app.get("/auth/callback", authCallback);
app.get("/billing", billingRoute);

// Shopify calls this on products/create and products/update (registered during install).
app.post("/webhooks/products", verifyWebhook, async (req, res) => {
  const product = req.body;
  const shop = req.get("x-shopify-shop-domain");
  try {
    if (isValidShop(shop)) {
      const gate = await isAllowed(shop);
      if (!gate.allowed) {
        console.log(`[billing] ${shop} has ${gate.count} products, needs ${gate.plan.name} plan; skipping`);
        return res.json({ ok: true, skipped: "subscription required" });
      }
    }
    const seo = await generateSeo(product);
    const imageId = product.images?.[0]?.id;
    const accessToken = isValidShop(shop) ? await getValidAccessToken(shop) : undefined;
    await writeSeoToProduct({ shop, accessToken, productId: product.id, imageId, seo });
    res.json({ ok: true, seo });
  } catch (err) {
    console.error("Error processing product webhook:", err);
    res.status(500).json({ ok: false, error: err.message });
  }
});

const port = process.env.PORT || 3000;
if (require.main === module) {
  app.listen(port, () => console.log(`autoseo-shopify listening on :${port} (LLM ${HAS_LLM_KEY ? "ON" : "OFF, using template fallback"})`));
}

module.exports = app;
