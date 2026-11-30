# SazeYar implementation pass 003

## Implemented in source

- Separate customer dashboard and seller operations dashboard, with route guards by profile role.
- Explicit sign-out action in account navigation and settings.
- Seller list reads active vendors from Supabase; RFQ requires selecting one or more real active vendors.
- RFQ submission calls the secure `ls_submit_quote` RPC; no success message is shown if the database call fails.
- Seller dashboard reads assigned real quote requests and submits real quote offers.
- Customer sees prior quote requests and submitted offers; accepting an offer calls `ls_accept_quote_offer`, which creates a real order atomically.
- Order tracking reads real orders and their status history; authorized seller/admin users can move orders through allowed states via `ls_update_order_status`.
- Product create, edit, archive, price and inventory actions are connected to Supabase and protected by RLS policies.
- Admin dashboard metrics and user/vendor lists use live database records instead of hardcoded KPI counts.
- Admin seller approval uses a privileged RPC and audit log; user signup metadata does not grant seller role.
- Contact form writes to a dedicated table and the admin inbox can track its status.
- Settings profile fields persist to Supabase; notification/language preferences persist locally in the browser.
- Product comparison works in the UI; the helper chat provides local workflow/quality guidance and clearly does not claim to be an LLM API.
- Removed the static sample orders from the order tracking view. Empty states now state that there are no real records.

## Required database step

Run `supabase/migrations/003_marketplace_workflows.sql` in the correct Supabase project after reviewing it. This migration creates the RPCs used for quote assignment, offer acceptance, order status changes, seller application/approval, contact requests, and seller-owned product write policies. The migration has not been run against the user's live database from this environment.

## Validation

- `node --check src/main.js`: passed.
- UI handler audit: every `app.*` handler referenced by the source is exported on `window.app`.
- `npm ci`: timed out in this environment.
- `npm run build`: not possible because Vite dependencies were not installed.
- Live Supabase/RLS/browser E2E tests: not run; no direct connection to the user's project is available in this session.

## Remaining verification before production

- Apply migration 003 and verify every function/table name against the live schema.
- Test signup/email-confirmation settings, seller application, admin approval, quote assignment, offer submission, order creation, order status transitions, product price/inventory writes, and contact request tracking with distinct real accounts.
- Run a production Vite build and browser test suite after `npm ci` succeeds.
- Configure a real secure LLM endpoint if the product needs generative AI; the built-in helper is deliberately rule-based and local.
