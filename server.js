const express = require("express");
const { generateSeo, HAS_LLM_KEY } = require("./seoGenerator");
const { writeSeoToProduct } = require("./shopifyClient");
const { getAccessToken } = require("./shopStore");
const { verifyWebhook } = require("./verifyWebhook");
const { auth, authCallback, isValidShop } = require("./auth");

const app = express();
// Keep the raw body around for HMAC verification before express.json parses it.
app.use(express.json({ limit: "1mb", verify: (req, res, buf) => { req.rawBody = buf; } }));

app.get("/health", (req, res) => {
  res.json({ ok: true, llmEnabled: HAS_LLM_KEY });
});

app.get("/auth", auth);
app.get("/auth/callback", authCallback);

// Shopify calls this on products/create and products/update (registered during install).
app.post("/webhooks/products", verifyWebhook, async (req, res) => {
  const product = req.body;
  const shop = req.get("x-shopify-shop-domain");
  try {
    const seo = await generateSeo(product);
    const imageId = product.images?.[0]?.id;
    await writeSeoToProduct({
      shop,
      accessToken: isValidShop(shop) ? getAccessToken(shop) : undefined,
      productId: product.id,
      imageId,
      seo
    });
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
