# AutoSEO for Shopify

Auto-generates SEO meta title, meta description, and image alt text for every
Shopify product on create/update, via webhook. Billed monthly per store
through Shopify's own Billing API (no bank account needed to start accruing
revenue — payouts just wait until Shopify has tax/bank info).

## Status
- Core pipeline (webhook -> SEO generation -> write-back) built and smoke-tested, 2026-12-03.
- Runs with zero cost/credentials in "template mode". Set `ANTHROPIC_API_KEY`
  to switch to real LLM-generated copy (cost: a fraction of a cent per product).
- Not yet connected to a real Shopify store (needs a Partner account + OAuth flow).

## Run it
```
npm install
npm start          # serves on :3000
npm test           # smoke test, no network/credentials needed
```

## Next steps to go live
1. Create a Shopify Partner account (free) and a development store (free) to test the real install flow.
2. Add OAuth install (`/auth`, `/auth/callback`) so each merchant's access token is stored per-shop.
3. Register the `products/create` and `products/update` webhooks on install.
4. Add Shopify Billing API recurring charge (e.g., free up to 10 products, $9.99/mo up to 100, $19.99/mo above).
5. Deploy somewhere with a public HTTPS URL (Render/Fly/Cloudflare Workers free tier).
6. List on the Shopify App Store once stable (free listing; review takes a few days).
7. Payouts: Shopify will hold them until tax/bank info is added — do this once the עוסק פטור is registered.

## Open question
Signing up for the Shopify Partner account and hosting needs an email on file.
Use the personal Gmail on record, or a separate address for this business?
