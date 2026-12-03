// Confirms a webhook body was actually signed by Shopify with our app secret,
// not just posted by anyone who finds the URL.

const crypto = require("node:crypto");

function verifyWebhook(req, res, next) {
  const hmacHeader = req.get("x-shopify-hmac-sha256");
  const secret = process.env.SHOPIFY_API_SECRET;

  // Demo mode (no secret configured yet, no live store connected): skip verification.
  if (!secret) return next();

  if (!hmacHeader || !req.rawBody) return res.status(401).send("Missing HMAC");

  const digest = crypto.createHmac("sha256", secret).update(req.rawBody).digest("base64");
  const ok = digest.length === hmacHeader.length &&
    crypto.timingSafeEqual(Buffer.from(digest), Buffer.from(hmacHeader));

  if (!ok) return res.status(401).send("Invalid HMAC");
  next();
}

module.exports = { verifyWebhook };
