# Seller registration fix

## What was wrong
- The registration form stored `requested_role=vendor_owner` in Supabase Auth metadata. Depending on the installed profile trigger, this could create a vendor-role profile before approval.
- The frontend then called `ls_request_vendor_account`, whose installed SQL function only allowed profile role `customer`. Errors were only logged to the console, so the user was routed onward without a seller application being created.
- The buyer-facing vendor picker only lists vendors with `status = active`, so pending seller applications must not appear as selectable suppliers until an administrator approves them.

## Fix included
- New registrations keep the profile role as `customer` until administrator approval and store the user's choice separately as `signup_intent`.
- Choosing seller runs the vendor-application RPC and displays a separate seller-onboarding status page, not the buyer dashboard.
- Login checks for an existing vendor application and routes pending applicants to the status page.
- A refresh-status action reads the application through a security-definer RPC.
- `SUPABASE_VENDOR_ONBOARDING_FIX.sql` updates the request RPC so it can safely recover existing unapproved vendor-role accounts, and adds `ls_my_vendor_application()`.
- The SQL does not approve any seller. Approval remains administrator-only.

## Required setup
1. Run `SUPABASE_VENDOR_ONBOARDING_FIX.sql` in the same Supabase project used by the app.
2. Use the new source ZIP and retain the existing `.env.local` values in the extracted project (do not share them).
3. Run `npm ci`, then `npm run dev -- --host 0.0.0.0 --port 5177`.
4. Test seller signup with a new email. The page should say the application is pending, and the admin must approve the seller before the seller can list products or receive buyer RFQs.
5. Test buyer signup separately; it should open the buyer dashboard.

## Validation
- `node --check src/main.js` passed.
- Production build could not be run in this environment because Vite dependencies were not available after the dependency install timed out.
- Live Supabase behavior has not been verified here; test using the actual Supabase project after running the SQL.
