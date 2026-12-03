const express = require("express");
const { generateSeo, HAS_LLM_KEY } = require("./seoGenerator");
const { writeSeoToProduct } = require("./shopifyClient");

const app = express();
app.use(express.json({ limit: "1mb" }));

app.get("/health", (req, res) => {
  res.json({ ok: true, llmEnabled: HAS_LLM_KEY });
});

// Shopify calls this on products/create and products/update (once a webhook is registered).
app.post("/webhooks/products", async (req, res) => {
  const product = req.body;
  try {
    const seo = await generateSeo(product);
    const imageId = product.images?.[0]?.id;
    await writeSeoToProduct({
      shop: req.get("x-shopify-shop-domain"),
      accessToken: process.env.SHOPIFY_ACCESS_TOKEN, // per-shop token in real install flow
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
