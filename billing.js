// Shopify Billing API: recurring app subscriptions priced by catalog size.
// Development stores get test charges; real stores are charged for real.

const { gql } = require("./shopifyClient");

const PLANS = [
  { name: "Free", maxProducts: 10, price: 0 },
  { name: "Growth", maxProducts: 100, price: 9.99 },
  { name: "Scale", maxProducts: Infinity, price: 19.99 }
];

const planForCount = count => PLANS.find(p => count <= p.maxProducts);
const rank = name => PLANS.findIndex(p => p.name === name);

async function billingState(shop, accessToken) {
  const d = await gql(shop, accessToken,
    `{ productsCount(limit: null) { count } currentAppInstallation { activeSubscriptions { id name status } } }`);
  const count = d.productsCount.count;
  const subscription = d.currentAppInstallation.activeSubscriptions.find(s => s.status === "ACTIVE") || null;
  const needed = planForCount(count);
  const enforce = process.env.BILLING_ENFORCE !== "false";
  const allowed = !enforce || needed.price === 0 || (!!subscription && rank(subscription.name) >= rank(needed.name));
  return { count, subscription, needed, allowed };
}

// Returns Shopify's approval page for a paid plan.
async function createSubscription(shop, accessToken, planName) {
  const plan = PLANS.find(p => p.name === planName && p.price > 0);
  if (!plan) throw new Error("Unknown plan");
  const info = await gql(shop, accessToken, `{ shop { plan { partnerDevelopment } } }`);
  const d = await gql(shop, accessToken, `
    mutation($name: String!, $returnUrl: URL!, $test: Boolean, $lineItems: [AppSubscriptionLineItemInput!]!) {
      appSubscriptionCreate(name: $name, returnUrl: $returnUrl, test: $test, lineItems: $lineItems) {
        confirmationUrl
        userErrors { field message }
      }
    }`, {
    name: plan.name,
    returnUrl: `https://admin.shopify.com/store/${shop.replace(".myshopify.com", "")}/apps/${process.env.SHOPIFY_API_KEY}`,
    test: info.shop.plan.partnerDevelopment || process.env.BILLING_TEST === "true",
    lineItems: [{
      plan: { appRecurringPricingDetails: { price: { amount: plan.price, currencyCode: "USD" }, interval: "EVERY_30_DAYS" } }
    }]
  });
  const r = d.appSubscriptionCreate;
  if (r.userErrors.length) throw new Error(r.userErrors.map(e => e.message).join("; "));
  return r.confirmationUrl;
}

async function cancelSubscription(shop, accessToken) {
  const { subscription } = await billingState(shop, accessToken);
  if (!subscription) return;
  const d = await gql(shop, accessToken,
    `mutation($id: ID!) { appSubscriptionCancel(id: $id) { userErrors { message } } }`, { id: subscription.id });
  const errors = d.appSubscriptionCancel.userErrors;
  if (errors.length) throw new Error(errors.map(e => e.message).join("; "));
}

module.exports = { PLANS, planForCount, billingState, createSubscription, cancelSubscription };
