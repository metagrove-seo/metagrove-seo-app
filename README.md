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
  (client ID/secret) saved to `.env` (not committed).
- Free development store `metagrove-seo-dev.myshopify.com` created.
- Public HTTPS URL via a `cloudflared` quick tunnel (free, no account), app
  URLs updated in the Dev Dashboard to point at it. **Ephemeral** — will
  change if the tunnel restarts; must be swapped for permanent hosting
  (Render/Fly/Cloudflare Workers) before real merchants install.
- Upgraded OAuth token exchange to request **expiring** offline access
  tokens (`expiring=1`), with automatic refresh (`getValidAccessToken` in
  `auth.js`/`shopStore.js`) — required by Shopify's 2026 non-expiring-token
  deprecation for new apps.
- **Full real install verified end-to-end**: installed the app on the dev
  store via the actual OAuth flow, confirmed both `products/create` and
  `products/update` webhooks registered via the Admin API, then created a
  real test product through the Admin API and confirmed — by re-querying
  the product's metafields — that the webhook fired, SEO copy was
  generated, and `global.title_tag`/`global.description_tag` were written
  back automatically, with no manual step. This is the core product
  feature working against a live store.
- Still needed before onboarding real merchants: permanent (non-ephemeral)
  public hosting, and Billing API recurring charges.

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
4. ~~Create an app in the Dev Dashboard to get `SHOPIFY_API_KEY`/`SHOPIFY_API_SECRET`~~ done. ~~Create a free development store and verify the real install + webhook flow end-to-end~~ done — confirmed real SEO write-back on a live product.
5. Add Shopify Billing API recurring charge (e.g., free up to 10 products, $9.99/mo up to 100, $19.99/mo above).
6. Deploy somewhere with a **permanent** public HTTPS URL (Render/Fly/Cloudflare Workers free tier) and set `HOST` to that URL — replaces the current ephemeral `cloudflared` quick tunnel.
7. List on the Shopify App Store once stable (free listing; review takes a few days).
8. Payouts: Shopify will hold them until tax/bank info is added — do this once the עוסק פטור is registered.

## Billing
Recurring plans via the Billing API (billing.js): free up to 10 products, Growth $9.99/mo up to 100, Scale $19.99/mo above. Test charges by default; set BILLING_TEST=false to charge for real. Merchants approve at GET /billing?shop=<shop>.myshopify.com; product webhooks skip SEO writes until the needed plan is active.

Billing enforcement is OFF by default (BILLING_ENFORCE=true to turn on). Shopify rejects the Billing API for apps without public distribution ("Apps without a public distribution cannot use the Billing API"), so enable it only after switching distribution to public in the Dev Dashboard.
