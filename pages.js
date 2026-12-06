// Public pages needed for the Shopify App Store listing: home, privacy policy, support.
const CONTACT = process.env.SUPPORT_EMAIL || "metagroveseo@gmail.com";

const { appPage } = require("./appPage");
const { isValidShop } = require("./auth");

function layout(title, body) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} - Metagrove SEO</title>
<style>body{font:16px/1.6 system-ui,sans-serif;max-width:720px;margin:40px auto;padding:0 20px;color:#1a1a1a}h1{font-size:28px}h2{margin-top:28px}a{color:#0a6b3d}</style></head><body>
<p><a href="/">Metagrove SEO</a> · <a href="/privacy">Privacy</a> · <a href="/support">Support</a></p>${body}</body></html>`;
}

function pages(app) {
  app.get("/", (req, res) => {
    const { shop } = req.query;
    if (shop) {
      if (!isValidShop(shop)) return res.status(400).send("Invalid shop");
      res.set("Content-Security-Policy", `frame-ancestors https://${shop} https://admin.shopify.com;`);
      return res.send(appPage(process.env.SHOPIFY_API_KEY));
    }
    res.send(layout("Home", `<h1>Metagrove SEO</h1>
<p>Automatic SEO for your Shopify products. When you add or edit a product, Metagrove SEO fills in any empty search title, search description and image alt text, using your product's own details. Text you wrote yourself is never changed.</p>
<h2>Pricing</h2><ul><li><b>Free</b>: up to 10 products</li><li><b>Growth</b>: $9.99/month, up to 100 products</li><li><b>Scale</b>: $19.99/month, larger catalogs</li></ul>
<p>Questions? <a href="/support">Contact support</a>.</p>`));
  });

  app.get("/privacy", (req, res) => {
    res.send(layout("Privacy Policy", `<h1>Privacy Policy</h1><p>Last updated: December 6, 2026</p>
<h2>What we access</h2><p>When you install Metagrove SEO we access your store's product data (title, type, tags, vendor, description and images) so we can generate and save SEO titles, descriptions and image alt text. We request only the permissions needed for this.</p>
<h2>What we store</h2><p>We store only your shop domain and the access token Shopify gives us, so the app can keep working for your store. We do not store your products, customers or orders, and we do not collect personal data of your customers.</p>
<p>The app runs on Render and its database is hosted by Neon.</p>
<h2>How we use it</h2><p>Product text may be processed to produce the SEO copy. We do not sell or share your data with third parties for marketing.</p>
<h2>Deletion</h2><p>When you uninstall the app, we delete your stored token. We also honor Shopify's data requests and erasure webhooks.</p>
<h2>Contact</h2><p>Questions or requests: <a href="mailto:${CONTACT}">${CONTACT}</a>.</p>`));
  });

  app.get("/support", (req, res) => {
    res.send(layout("Support", `<h1>Support</h1><p>We usually reply within one business day.</p>
<p>Email: <a href="mailto:${CONTACT}">${CONTACT}</a></p>
<h2>Common questions</h2><p><b>How do I generate SEO for existing products?</b> Open the app in your Shopify admin and press "Fill missing SEO now". New and updated products are processed automatically.</p>
<p><b>Will it change text I wrote?</b> No. Only empty fields are filled. To have a field written again, clear it and save the product.</p>
<p><b>How do I cancel a paid plan?</b> Open the app and press "Cancel paid plan", or uninstall the app.</p>`));
  });
}

module.exports = { pages };
