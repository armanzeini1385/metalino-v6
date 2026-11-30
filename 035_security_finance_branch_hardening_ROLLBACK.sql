-- 035 ROLLBACK: FAIL CLOSED / بازگشت ۰۳۵: مسدود و بدون تغییر
-- A faithful down migration would restore known-unsafe pre-035 function bodies:
-- 010 lost row_security=off, finance mutations lost serialization/null-safe
-- idempotency/balance checks, SELECT policies became over-restrictive, and the
-- branch-assignment RPC did not exist. Recreating those definitions would
-- reintroduce security and finance vulnerabilities. No partial reversal is
-- attempted, and no function, policy, row, grant, or RLS setting is changed.
-- Manual restoration from a VERIFIED PRE-035 BACKUP is required, followed by
-- reconciliation of finance, security, and branch data. Keep 035 in place until
-- that recovery plan is approved. This script intentionally aborts.
begin;
set local search_path = pg_catalog, public, pg_temp;

do $fail_closed$
begin
  raise exception
    'ROLLBACK 035 FAILED CLOSED: reverting security/finance/branch hardening would reintroduce known vulnerabilities. No changes made. Manual restoration from a verified pre-035 backup is required. / بازگشت ۰۳۵ مسدود است: بازگرداندن تغییرات امنیتی و مالی و شعبه‌ای آسیب‌پذیری‌های شناخته‌شده را دوباره ایجاد می‌کند. هیچ تغییری اعمال نشد. بازگردانی دستی از یک پشتیبان تأییدشده پیش از ۰۳۵ الزامی است.';
end
$fail_closed$;

-- Unreachable: retained so the transaction block is structurally complete.
commit;
