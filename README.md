# Metagrove SEO for Shopify

Fills empty product SEO titles, SEO descriptions and image alt text from the
product's own data. Embedded Shopify app; text the merchant wrote is never changed.

- Live: https://metagrove-seo-app.onrender.com (deploys from `main`)
- `npm test` needs no credentials. `npm start` reads `.env`.
- App settings and webhooks live in `shopify.app.toml`; release with `shopify app deploy`.
- Env: SHOPIFY_API_KEY, SHOPIFY_API_SECRET, DATABASE_URL. Optional: ANTHROPIC_API_KEY
  (LLM text), BILLING_ENFORCE=false (turn the paywall off), BILLING_TEST=true.
- Plans: free up to 10 products, Growth $9.99 up to 100, Scale $19.99 above.
  Development stores get test charges. The Billing API needs public distribution.
