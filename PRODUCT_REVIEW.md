# Product review (local only)
Existing ls_products lifecycle: draft, active, archived. Migration 011 preserves these values and existing rows; no duplicate table. Null reason on a draft means awaiting review. Rejection stores the current reason, not a permanent history. Resubmission clears it. Rollback refuses outstanding rejections. Apply only after reviewing 007–010 in staging. Neither migration nor rollback executed.

Inventory panel: open the draft queue, expand a product, inspect store, current prices and inventory. Admin can correct name/spec, publish or reject. Vendor sees own drafts and may correct/resubmit. Review edits update only ls_products; catalog edit no longer writes price/stock. Revision predicate guards against concurrent review. Published items return to catalog.

Pending staging: role isolation, nested PostgREST relations, concurrent decisions, legacy drafts, inventory invariance, rollback. Product creation still creates product/price/inventory in three requests; failure can leave an incomplete draft. Review UI checks price and inventory before publishing. No historical decision log.

Next audit started: snapshot shows ls_ad_campaigns member policy permits ALL for store members without status-transition checks. Confirm intended approval rules before narrowing campaign writes.
