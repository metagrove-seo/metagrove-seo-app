const assert = require("node:assert");
const { optimizeProduct } = require("../shopifyClient");
const { billingState } = require("../billing");
const generate = async () => ({ metaTitle: "T", metaDescription: "D", altText: "A" });

function mock(answer) {
  const sent = [];
  global.fetch = async (url, o) => {
    const body = JSON.parse(o.body);
    sent.push(body);
    return { ok: true, status: 200, json: async () => ({ data: answer(body) }) };
  };
  return sent;
}
async function run(product) {
  const sent = mock(body => body.query.startsWith("query") ? { product }
    : { productUpdate: { userErrors: [] }, productUpdateMedia: { mediaUserErrors: [] } });
  const updated = await optimizeProduct({ shop: "a.myshopify.com", accessToken: "x", productId: 1, generate });
  return { updated, sent };
}
const image = (id, alt) => ({ id, alt, mediaContentType: "IMAGE" });
const state = (count, plan) => {
  mock(() => ({ productsCount: { count }, currentAppInstallation: { activeSubscriptions: plan ? [{ id: "s", name: plan, status: "ACTIVE" }] : [] } }));
  return billingState("a.myshopify.com", "x");
};

(async () => {
  const filled = await run({ id: "p", seo: { title: "mine", description: "mine" }, media: { nodes: [image("m", "mine")] } });
  assert.strictEqual(filled.sent.length, 1, "must not overwrite merchant text");

  const partial = await run({ id: "p", seo: { title: "mine", description: null }, media: { nodes: [image("m", "mine"), image("n", "")] } });
  assert.deepStrictEqual(partial.updated, ["description", "altText"]);
  assert.deepStrictEqual(partial.sent[1].variables.product.seo, { title: "mine", description: "D" });
  assert.deepStrictEqual(partial.sent[2].variables.media, [{ id: "n", alt: "A (2)" }]);

  const same = await run({ id: "p", title: "T", descriptionHtml: "D", seo: { title: null, description: null }, media: { nodes: [] } });
  assert.deepStrictEqual(same.updated, [], "Shopify's own default is not a fill");
  assert.strictEqual(same.sent.length, 1);

  for (const [count, plan, allowed] of [[10, null, true], [11, null, false], [11, "Growth", true], [101, "Growth", false], [101, "Scale", true]]) {
    assert.strictEqual((await state(count, plan)).allowed, allowed, `${count} products on ${plan}`);
  }
  console.log("CLIENT TEST PASSED");
})().catch(e => { console.error(e); process.exit(1); });
