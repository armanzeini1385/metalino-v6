# SazeYar — First Engineering Pass

## Scope reviewed
- Existing Vite + vanilla JavaScript frontend with Supabase JS client.
- Existing Supabase migration `supabase/migrations/001_luckysteel_core.sql` and the existing marketplace schema.
- Contract requirements visible in the supplied contract: platform structure/panels, user and seller registration, product and price entry, search, quote requests, order registration/tracking, and testing of main flows.

## Findings from the supplied code
1. Product, vendor, and order collections were hardcoded in `src/main.js`; they were not reliably sourced from PostgreSQL.
2. The quote form only displayed a toast. It did not insert a quote into `ls_quotes`.
3. The cart called `app.submitQuote()` but that function did not exist.
4. Sign-in/sign-up called `render()` before reading the inputs, which could replace the form and lose the user's entered values.
5. Several controls displayed success-like messages even though no service operation was implemented.
6. The AI chat returned canned text and had no model/API connection.
7. Protected dashboard routes were not enforced in the frontend router.
8. The profile RLS policy in migration 001 allowed a user to update their own whole profile row, including `role`; the browser must not be trusted to assign privileged roles.
9. Navigation uses hash routes (`#/...`), not independent pathname routes. It is still a single Vite SPA with view-level routing.

## Changes made in this pass
- Fixed auth input handling by capturing input values before rendering the loading state.
- Removed use of user-editable `user_metadata.requested_role` as an authorization fallback. A vendor signup request no longer automatically grants vendor permissions.
- Added frontend route guards for vendor, inventory, ads, orders, settings, and admin-only views. These are a usability layer, not a substitute for database RLS.
- Added live catalog loading from `ls_products`, related categories/vendors, current prices, and inventory when the configured Supabase schema returns data. The existing demo catalogue remains a fallback.
- Added a visible demo-data notice whenever the catalogue is not loaded from the live database.
- Implemented RFQ insertion into `ls_quotes` with `status='submitted'` and the form fields stored in `notes`; the UI only confirms success after the database returns a successful insert.
- Connected the quote cart to the RFQ form. Cart products remain marked as demo-derived text until product IDs come from the live database.
- Changed generic placeholder actions and AI responses so they do not pretend a real operation or AI call has occurred.
- Added `supabase/migrations/002_profile_role_security.sql` to prevent client-side role escalation and reduce profile table privileges.

## Important limitations / not yet complete
- Migration 002 has **not** been run against the user's Supabase project. Apply only after confirming migration 001/schema compatibility and reviewing the target environment.
- The production build could not be run in this environment: `npm ci` did not complete and the Vite executable remained unavailable. `node --check src/main.js` passed.
- Orders, seller KPIs, admin metrics, users table, settings save, campaigns, contact form, and several service tools still contain sample data or placeholder actions. They are not production-complete.
- AI is not connected to an LLM/API. No AI key or secure server-side endpoint was supplied.
- Vendor approval/admin role assignment needs a trusted admin workflow or server-side RPC; it must not be granted by signup metadata.
- Independent pathname routes, complete order lifecycle, product create/edit, inventory writes, audit logs, full RLS tests, and browser end-to-end tests remain outstanding.

## Safe local setup
1. Copy `.env.local.example` to `.env.local`.
2. Set `VITE_SUPABASE_URL` and the Supabase publishable/anon key only. Never put a `service_role` key in frontend env files.
3. Install dependencies with `npm ci`, then run `npm run dev`.
4. Before using real data, verify the target Supabase project and migration status. Do not run schema files blindly against an existing production database.

## Test evidence
- `node --check src/main.js`: passed.
- `npm run build`: not run successfully; `vite: not found` because dependency installation did not complete.
- Supabase SQL migration execution: not run; no direct database execution session was available.
- Browser end-to-end / RLS authorization tests: not run.
