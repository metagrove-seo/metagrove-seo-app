const assert = require("assert");
const { writeSeoToProduct } = require("../shopifyClient");
const seo = { metaTitle: "T", metaDescription: "D", altText: "A" };

async function run(product) {
  const sent = [];
  global.fetch = async (url, o) => {
    const body = JSON.parse(o.body);
    sent.push(body);
    const data = body.query.startsWith("query") ? { product }
      : { productUpdate: { userErrors: [] }, productUpdateMedia: { mediaUserErrors: [] } };
    return { ok: true, json: async () => ({ data }) };
  };
  const r = await writeSeoToProduct({ shop: "a.myshopify.com", accessToken: "x", productId: 1, seo });
  return { r, sent };
}

(async () => {
  const filled = await run({ seo: { title: "mine", description: "mine" }, media: { nodes: [{ id: "m", alt: "mine", mediaContentType: "IMAGE" }] } });
  assert.strictEqual(filled.sent.length, 1, "must not overwrite merchant text");
  const partial = await run({ seo: { title: "mine", description: null }, media: { nodes: [{ id: "m", alt: "", mediaContentType: "IMAGE" }] } });
  assert.deepStrictEqual(partial.r.updated, ["description", "altText"]);
  assert.deepStrictEqual(partial.sent[1].variables.product.seo, { title: "mine", description: "D" });
  console.log("CLIENT TEST PASSED");
})().catch(e => { console.error(e); process.exit(1); });
