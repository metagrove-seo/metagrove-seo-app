const assert = require("node:assert");
const crypto = require("node:crypto");
process.env.SHOPIFY_API_KEY = "key";
process.env.SHOPIFY_API_SECRET = "secret";
delete process.env.DATABASE_URL;
delete process.env.ANTHROPIC_API_KEY;
const app = require("../server");
const { verifySessionToken } = require("../auth");
const { templateSeo } = require("../seoGenerator");

const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");
function jwt(claims, secret = "secret") {
  const body = `${b64({ alg: "HS256" })}.${b64(claims)}`;
  return `${body}.${crypto.createHmac("sha256", secret).update(body).digest("base64url")}`;
}

async function main() {
  const server = app.listen(0);
  const base = `http://localhost:${server.address().port}`;
  const post = (path, sig) => fetch(base + path, {
    method: "POST", body: "{}",
    headers: { "content-type": "application/json", ...(sig && { "x-shopify-hmac-sha256": sig }) }
  });
  const good = crypto.createHmac("sha256", "secret").update("{}").digest("base64");

  assert.strictEqual((await (await fetch(`${base}/health`)).json()).ok, true);

  for (const path of ["/webhooks/products", "/webhooks/compliance", "/webhooks/uninstalled"]) {
    assert.strictEqual((await post(path, good)).status, 200, path);
    assert.strictEqual((await post(path, "forged")).status, 401, path);
    assert.strictEqual((await post(path)).status, 401, path);
  }
  assert.strictEqual((await fetch(`${base}/api/status`)).status, 401);

  const now = Math.floor(Date.now() / 1000);
  const claims = { aud: "key", exp: now + 60, nbf: now - 1, dest: "https://a.myshopify.com" };
  assert.strictEqual(verifySessionToken(jwt(claims)), "a.myshopify.com");
  assert.strictEqual(verifySessionToken(jwt(claims, "wrong")), null);
  assert.strictEqual(verifySessionToken(jwt({ ...claims, exp: now - 60 })), null);
  assert.strictEqual(verifySessionToken(jwt({ ...claims, aud: "other" })), null);
  assert.strictEqual(verifySessionToken(jwt({ ...claims, dest: "https://evil.com" })), null);

  const screen = await fetch(`${base}/?shop=a.myshopify.com`);
  assert.match(screen.headers.get("content-security-policy"), /frame-ancestors https:\/\/a\.myshopify\.com/);
  const html = await screen.text();
  assert.ok(html.includes("app-bridge.js"));
  new Function(html.split("<script>")[1].split("</script>")[0]); // screen script parses
  assert.strictEqual((await fetch(`${base}/?shop=%22%3E%3Cscript%3E`)).status, 400);

  const seo = templateSeo({ title: "Hiking Jacket", vendor: "TrailPeak", productType: "Jacket", descriptionHtml: "<p>Light &amp; waterproof.</p>" });
  assert.deepStrictEqual(seo, { metaTitle: "Hiking Jacket | TrailPeak", metaDescription: "Light & waterproof.", altText: "Hiking Jacket" });
  const long = templateSeo({ title: "מעיל ".repeat(30), descriptionHtml: "word ".repeat(100) });
  assert.ok(Array.from(long.metaTitle).length <= 60 && Array.from(long.metaDescription).length <= 155);
  assert.ok(!/shipping|returns/i.test(JSON.stringify(templateSeo({ title: "Mug" }))), "no invented claims");

  console.log("SMOKE TEST PASSED");
  server.close();
}

main().catch(err => { console.error("SMOKE TEST FAILED:", err); process.exit(1); });
