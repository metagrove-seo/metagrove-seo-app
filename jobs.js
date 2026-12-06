// Background work, so webhooks can be answered within Shopify's 5 second limit.
const { getValidAccessToken } = require("./auth");
const { optimizeProduct, fillProduct, productPage, needsSeo } = require("./shopifyClient");
const { billingState } = require("./billing");
const { generateSeo } = require("./seoGenerator");

const running = new Map(); // "shop/productId" -> run again afterwards?

async function handleProduct(shop, productId) {
  const key = `${shop}/${productId}`;
  if (running.has(key)) { running.set(key, true); return; }
  running.set(key, false);
  try {
    do {
      running.set(key, false);
      const accessToken = await getValidAccessToken(shop);
      if (!accessToken) return console.log(`[webhook] no token for ${shop}; open the app to reconnect`);
      const state = await billingState(shop, accessToken);
      if (!state.allowed) return console.log(`[billing] ${shop} needs the ${state.needed.name} plan; skipping`);
      const updated = await optimizeProduct({ shop, accessToken, productId, generate: generateSeo });
      if (updated.length) console.log(`[seo] ${shop} product ${productId}: filled ${updated.join(", ")}`);
    } while (running.get(key));
  } catch (err) {
    console.error(`[seo] ${shop} product ${productId} failed:`, err.message);
  } finally {
    running.delete(key);
  }
}

const bulk = new Map(); // shop -> progress of "fill all existing products"
const bulkStatus = shop => bulk.get(shop) || null;

// Safe to run again at any time: only empty fields are filled.
function startBulk(shop) {
  if (bulk.get(shop)?.running) return bulk.get(shop);
  const job = { running: true, checked: 0, filled: 0, failed: 0, error: null };
  bulk.set(shop, job);
  (async () => {
    let cursor = null;
    do {
      const accessToken = await getValidAccessToken(shop);
      if (!accessToken) throw new Error("not connected");
      const page = await productPage(shop, accessToken, cursor);
      for (const product of page.nodes) {
        job.checked++;
        if (!needsSeo(product)) continue;
        try {
          if ((await fillProduct(shop, accessToken, product, generateSeo)).length) job.filled++;
        } catch (err) {
          job.failed++;
          console.error(`[bulk] ${shop} ${product.id}:`, err.message);
        }
      }
      cursor = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
    } while (cursor);
  })()
    .catch(err => { job.error = "Stopped early. Press the button again to continue."; console.error(`[bulk] ${shop}:`, err.message); })
    .finally(() => { job.running = false; });
  return job;
}

module.exports = { handleProduct, startBulk, bulkStatus };
