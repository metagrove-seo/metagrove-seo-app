// Shopify Billing API: recurring app subscriptions priced by catalog size.
//   <= 10 products  -> free
//   <= 100 products -> $9.99 / month  ("Growth")
//   > 100 products  -> $19.99 / month ("Scale")
// Set BILLING_TEST=false in .env to charge real money; default is test charges.

const { getValidAccessToken, isValidShop } = require("./auth");

const { HOST, BILLING_TEST } = process.env;
const TEST = BILLING_TEST !== "false";
const API = "2025-01";

const PLANS = [
  { name: "Free", maxProducts: 10, price: 0 },
  { name: "Growth", maxProducts: 100, price: 9.99 },
  { name: "Scale", maxProducts: Infinity, price: 19.99 }
];

function planForCount(count) {
  return PLANS.find(p => count <= p.maxProducts);
}

async function gql(shop, query, variables) {
  const token = await getValidAccessToken(shop);
  if (!token) throw new Error("Shop not installed");
  const res = await fetch(`https://${shop}/admin/api/${API}/graphql.json`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-shopify-access-token": token },
    body: JSON.stringify({ query, variables })
  });
  if (!res.ok) throw new Error(`GraphQL ${res.status}`);
  const json = await res.json();
  if (json.errors) throw new Error(JSON.stringify(json.errors));
  return json.data;
}

async function productCount(shop) {
  const d = await gql(shop, `{ productsCount { count } }`);
  return d.productsCount.count;
}

async function activeSubscription(shop) {
  const d = await gql(shop, `{ currentAppInstallation { activeSubscriptions { id name status } } }`);
  return d.currentAppInstallation.activeSubscriptions.find(s => s.status === "ACTIVE") || null;
}

// Does this shop's catalog size need a paid plan it hasn't bought yet?
async function isAllowed(shop) {
  // Shopify only permits the Billing API on publicly distributed apps, so enforcement is opt-in.
  if (process.env.BILLING_ENFORCE !== "true") return { allowed: true, count: null, plan: null };
  const count = await productCount(shop);
  const plan = planForCount(count);
  if (plan.price === 0) return { allowed: true, count, plan };
  const sub = await activeSubscription(shop);
  // Any active subscription whose name matches the needed tier or a higher one.
  const rank = n => PLANS.findIndex(p => p.name === n);
  const ok = sub && rank(sub.name) >= rank(plan.name);
  return { allowed: !!ok, count, plan };
}

async function createSubscription(shop, plan) {
  const d = await gql(shop, `
    mutation($name: String!, $returnUrl: URL!, $test: Boolean, $lineItems: [AppSubscriptionLineItemInput!]!) {
      appSubscriptionCreate(name: $name, returnUrl: $returnUrl, test: $test, lineItems: $lineItems) {
        confirmationUrl
        userErrors { field message }
      }
    }`, {
    name: plan.name,
    returnUrl: `https://${shop}/admin/apps`,
    test: TEST,
    lineItems: [{
      plan: { appRecurringPricingDetails: { price: { amount: plan.price, currencyCode: "USD" }, interval: "EVERY_30_DAYS" } }
    }]
  });
  const r = d.appSubscriptionCreate;
  if (r.userErrors.length) throw new Error(r.userErrors.map(e => e.message).join("; "));
  return r.confirmationUrl;
}

// GET /billing?shop=x.myshopify.com -> redirects to Shopify's approval page for the needed tier.
async function billingRoute(req, res) {
  const { shop } = req.query;
  if (!isValidShop(shop)) return res.status(400).send("Invalid shop");
  try {
    const count = await productCount(shop);
    const plan = planForCount(count);
    if (plan.price === 0) return res.send(`Your ${count} products fit the free plan. Nothing to pay.`);
    res.redirect(await createSubscription(shop, plan));
  } catch (err) {
    console.error("billing failed:", err);
    res.status(500).send("Could not start billing: " + err.message);
  }
}

module.exports = { PLANS, planForCount, isAllowed, billingRoute, createSubscription };
