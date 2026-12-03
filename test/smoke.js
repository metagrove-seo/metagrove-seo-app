const assert = require("node:assert");
const app = require("../server");

const fakeProduct = {
  id: 123456,
  title: "Men's Waterproof Hiking Jacket",
  vendor: "TrailPeak",
  product_type: "Jacket",
  tags: "hiking,waterproof,outdoor",
  body_html: "<p>A lightweight, waterproof jacket built for all-weather hiking trips.</p>",
  images: [{ id: 999, src: "https://example.com/jacket.jpg" }]
};

async function main() {
  const server = app.listen(0);
  const port = server.address().port;
  const base = `http://localhost:${port}`;

  const health = await (await fetch(`${base}/health`)).json();
  console.log("health:", health);
  assert.strictEqual(health.ok, true);

  const res = await fetch(`${base}/webhooks/products`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(fakeProduct)
  });
  const body = await res.json();
  console.log("webhook response:", body);

  assert.strictEqual(res.status, 200);
  assert.ok(body.seo.metaTitle.length > 0 && body.seo.metaTitle.length <= 60);
  assert.ok(body.seo.metaDescription.length > 0 && body.seo.metaDescription.length <= 155);
  assert.ok(body.seo.altText.length > 0 && body.seo.altText.length <= 125);

  console.log("SMOKE TEST PASSED");
  server.close();
}

main().catch(err => {
  console.error("SMOKE TEST FAILED:", err);
  process.exit(1);
});
