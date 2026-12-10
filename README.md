# GODIA PRIME CONNECT ENTERPRISE — Cloudflare starter

This repository contains the supplied GODIA PRIME application frontend plus the minimum project files needed to begin a fresh Cloudflare Workers + Static Assets + D1 deployment.

## Important review result

The supplied `index.html` is a large single-page application (about 245 KB) with 19 page sections and many embedded JavaScript modules. It includes customer registration, supplier/distributor registration, phone/PIN login, owner bootstrap screen, marketplace/catalogue, cart/checkout, order history/tracking, M-PESA STK initiation UI, POS, supplier desk, business tools, Face Prime community, AI chat UI, PWA install UI and local offline storage.

**The HTML is not a complete deployable system by itself.** It calls same-origin `/api/...` endpoints and expects a Cloudflare backend, D1 database, secrets and external services. It also expects icons, a web manifest and `sw.js`. Those files are included here.

This is a **starter deployment package, not a production-ready commerce/payment system**. The Worker implements health, owner setup, PIN registration/login, session verification, product listing/basic supplier product creation, settings and a basic feed. Other API modules return an explicit HTTP 501 response rather than pretending to process orders/payments. Do not accept live customer orders or money until those modules are implemented, secured and tested.

## Repository layout

- `public/index.html` — supplied app (preserved as provided)
- `public/manifest.webmanifest` — PWA metadata
- `public/sw.js` and `public/offline.html` — app-shell caching/offline fallback
- `public/icons/` — starter icon files (replace with your official logo if available)
- `backend/src/index.js` — Cloudflare Worker API and static asset handler
- `database/migrations/0001_initial.sql` — D1 tables and indexes
- `wrangler.jsonc` — Cloudflare configuration; replace the D1 database ID
- `package.json` — Wrangler scripts

## Before publishing

1. Create a new GitHub repository and upload the **contents** of this folder (not the ZIP file itself).
2. In Cloudflare, create a D1 database named `godia-prime-connect-db`.
3. Copy the new database ID into `wrangler.jsonc`, replacing `REPLACE_WITH_YOUR_NEW_D1_DATABASE_ID`.
4. In Cloudflare Workers & Pages, create a Worker named `godia-prime-connect-enterprise` or connect the GitHub repository through Workers Builds. Configure build/deploy command as `npx wrangler deploy` and root directory `/` if using the repository root.
5. Set the Worker secret `BOOTSTRAP_SECRET` in Worker Settings → Variables and Secrets. Use a long random value; do not put it in GitHub or in `index.html`.
6. Apply the D1 migration:
   `npx wrangler d1 migrations apply godia-prime-connect-db --remote`
7. Deploy the Worker. Check `https://YOUR-WORKER.workers.dev/api/health`.
8. Open the site, choose Owner, then use the one-time owner setup. Keep the bootstrap secret private.

If using a local Wrangler workflow, install Node.js and run `npm install`, then `npx wrangler login`, `npx wrangler d1 create godia-prime-connect-db`, update the D1 ID, `npx wrangler d1 migrations apply godia-prime-connect-db --remote`, set the secret with `npx wrangler secret put BOOTSTRAP_SECRET`, then `npx wrangler deploy`.

## Critical app/API work still required

The supplied frontend calls these additional services that are not fully implemented in this starter: `/api/orders` creation and status updates, `/api/pay/stk` and `/api/pay/status/:id` (Daraja callbacks and reconciliation), `/api/pos/products`, `/api/pos/sales`, `/api/biz/*` multi-till sync, `/api/supplier/seed`, `/api/supplier/prices`, `/api/supplier/products` updates, `/api/ai`, full `/api/feed` moderation/deletion and other supplier/admin actions. Some of the business suite stores data in `localStorage`; the app itself labels some of that mode as local-only and not centrally backed up.

Do not add real M-PESA credentials until Daraja integration, callback URL validation, idempotency, reconciliation, audit logging and production testing are complete. Never collect or store M-PESA PINs or OTPs. PINs for this app are hashed in the starter Worker; use HTTPS only.

## Important operational notes

- The service worker caches the static app shell only. Live API features still need internet.
- The supplied frontend loads Tailwind from `https://cdn.tailwindcss.com` and loads Kenya administrative division JSON from GitHub raw URLs during registration. Those are external dependencies and may not work offline.
- Registration form asks for personal and business identity/location details. Publish a complete privacy notice, retention rules, access controls and verified privacy contact before public launch.
- Review all contact numbers, supplier identity, default catalogue/product details, social links and app copy before launch.
- Replace the generated GP placeholder icons with the official GODIA PRIME logo if you have one.


## Commerce-only icon integration
This version uses only features found in the supplied `index.html`: browsing/marketplace, customer and retailer registration, supplier/distributor functions, cart, orders and delivery, POS/till, shop stock, customers and debts, multi-till/M-PESA, supplier/agent contacts, owner dashboard, Face Prime community, profile/help, and business reports/settings where present.
No Bible School, prayer, church, ministry, worship, or other unrelated faith features have been added.
- `public/icons/` contains the app/PWA icons.
- `public/icons/features/` contains only commerce/business feature icons.
- `public/marketing/` contains the promotional banner.
- The manifest points to the new app icons; the service worker cache is `godia-prime-shell-v3` and includes these assets.
Cloudflare serves them as static assets under `/icons/...` and `/marketing/...`.

### Scope correction
The asset set is restricted to commerce and business functions visible in the supplied `index.html`. No church, Bible School, prayer, ministry, worship, or unrelated promotional banner is included. No new application module has been introduced by this icon update.
