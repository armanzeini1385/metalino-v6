# Implementation Report 004 — Preserve v12 Homepage UX, Use Live Data

## Scope
- Based on the v12/v13 project sources, the original homepage structure from `src/ref/home.html` is retained.
- The redesigned replacement homepage from v13 is not used.
- Existing dark-mode palette and SVG theme-toggle work from v13 are retained.
- Catalog remains data-first; if Supabase is unconfigured or catalog queries fail, the product/vendor arrays are cleared rather than populated with demo records.

## Homepage data slots now hydrated from Supabase-backed state
- Hero statistics: verified active vendor count, database product count, and an unavailable marker for response time (no fabricated average).
- Hero price card: up to five products with a valid price.
- Main price table: products/prices/units/vendors/cities from loaded catalog; no fake trend percentages or fake last-updated times.
- Vendor carousel: verified vendors from loaded catalog; ratings and response times show unavailable markers unless real values are added.
- Sample seller quote rows: replaced with current catalog product/vendor/price records.
- Fixed claims about a specific warehouse location, current update time, and guaranteed province coverage removed from the homepage/header.

## Order status permissions
- Added a client-side role and vendor-membership guard to `updateOrderStatus`.
- Existing SQL RPC `ls_update_order_status` also checks administrator/vendor membership and validates allowed status transitions server-side.
- Client-side checks are not a substitute for server-side authorization; the SQL RPC remains the security boundary.

## Validation
- `node --check src/main.js`: PASS.
- `npm run build`: BLOCKED because `vite` is not installed in the available `node_modules`; dependency installation/build must be run in a network-enabled development environment.
- Live Supabase and browser end-to-end tests: NOT RUN. They require the configured project and test accounts.

## Remaining data limitations
- Price trend history is not connected; trends intentionally display as unavailable.
- Real seller rating, response-time metrics, and price timestamp need persisted source fields/history before they can be truthfully displayed.
- Validate that the Supabase schema's price units/currency are consistent with the labels shown in the UI before production deployment.
