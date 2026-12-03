# AutoSEO for Shopify

Auto-generates SEO meta title, meta description, and image alt text for every
Shopify product on create/update, via webhook. Billed monthly per store
through Shopify's own Billing API (no bank account needed to start accruing
revenue — payouts just wait until Shopify has tax/bank info).

## Status
- Core pipeline (webhook -> SEO generation -> write-back) built and smoke-tested, 2026-12-03.
- Runs with zero cost/credentials in "template mode". Set `ANTHROPIC_API_KEY`
  to switch to real LLM-generated copy (cost: a fraction of a cent per product).
- OAuth install flow (`/auth`, `/auth/callback`), per-shop access token storage,
  and webhook HMAC verification added, 2026-12-03.
- Shopify Partner account created and verified (metagroveseo@gmail.com, org "Metagrove SEO").
- App "Metagrove SEO" created in the Dev Dashboard, released, and credentials
  (client ID/secret) saved to `.env` (not committed). Verified locally: server
  starts with real credentials and `/auth?shop=...` redirects correctly.
- Still needed: a dev store to test the real install flow end-to-end, and a
  public HTTPS deploy target (the app's URL/redirect URL currently point at
  `https://metagroveseo.com`, a placeholder domain not yet live — must be
  updated in the Dev Dashboard once real hosting exists).

## Run it
```
npm install
npm start          # serves on :3000
npm test           # smoke test, no network/credentials needed
```

## Next steps to go live
1. ~~Create a Shopify Partner account~~ done.
2. ~~Add OAuth install flow~~ done.
3. ~~Register webhooks on install~~ done (in `auth.js`, fires right after token exchange).
4. ~~Create an app in the Dev Dashboard to get `SHOPIFY_API_KEY`/`SHOPIFY_API_SECRET`~~ done. Still need: create a free development store to test the real install flow end-to-end.
5. Add Shopify Billing API recurring charge (e.g., free up to 10 products, $9.99/mo up to 100, $19.99/mo above).
6. Deploy somewhere with a public HTTPS URL (Render/Fly/Cloudflare Workers free tier) and set `HOST` to that URL.
7. List on the Shopify App Store once stable (free listing; review takes a few days).
8. Payouts: Shopify will hold them until tax/bank info is added — do this once the עוסק פטור is registered.
