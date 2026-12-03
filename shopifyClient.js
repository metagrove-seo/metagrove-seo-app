// Minimal Shopify Admin API client: writes generated SEO fields back onto a product.
// Not called yet in demo mode (no live store connected) — logs what it WOULD send instead.

async function writeSeoToProduct({ shop, accessToken, productId, seo, imageId }) {
  if (!shop || !accessToken) {
    console.log("[shopifyClient] DEMO MODE (no shop/accessToken) — would update product", productId, "with:", seo);
    return { demo: true, seo };
  }

  const base = `https://${shop}/admin/api/2025-01`;

  const productRes = await fetch(`${base}/products/${productId}.json`, {
    method: "PUT",
    headers: {
      "content-type": "application/json",
      "x-shopify-access-token": accessToken
    },
    body: JSON.stringify({
      product: {
        id: productId,
        metafields_global_title_tag: seo.metaTitle,
        metafields_global_description_tag: seo.metaDescription
      }
    })
  });
  if (!productRes.ok) throw new Error(`Shopify product update failed: ${productRes.status}`);

  if (imageId) {
    const imgRes = await fetch(`${base}/products/${productId}/images/${imageId}.json`, {
      method: "PUT",
      headers: {
        "content-type": "application/json",
        "x-shopify-access-token": accessToken
      },
      body: JSON.stringify({ image: { id: imageId, alt: seo.altText } })
    });
    if (!imgRes.ok) throw new Error(`Shopify image alt-text update failed: ${imgRes.status}`);
  }

  return { demo: false };
}

module.exports = { writeSeoToProduct };
