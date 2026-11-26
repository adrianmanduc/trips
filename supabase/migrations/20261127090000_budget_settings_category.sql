-- ----------------------------------------------------------------------------
-- The budget page (Trip JSON v5).
--
-- A trip's costs are its `price` private details; the budget page lists and
-- totals them. To total costs in several currencies it needs the trip's home
-- currency and the planning rates the planner typed. Those are one more kind
-- of private detail, `budget_settings`, kept in the existing `fields` JSON:
-- { "baseCurrency": "EUR", "rates": { "RON": 0.2 } }. It is trip-wide (no
-- target) and a trip has at most one; the application checks both, as it
-- checks every category's fields.
--
-- Like every private detail it reaches members and Full trip viewers only:
-- `highlights_trip_snapshot` never reads this table.
-- ----------------------------------------------------------------------------

alter type public.private_detail_category add value if not exists 'budget_settings';
