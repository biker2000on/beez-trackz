-- +goose Up
-- What a creamed honey batch is made of and how it set. The seed is bought-in
-- creamed honey stirred into the harvest lot's honey: it is not bulk honey of
-- ours, so it is recorded on the batch and never drawn from the ledger. Its
-- price is a linked expense (product_batch_expenses), like any ingredient.
-- hold_temp_c and hold_days are the cold rest that sets the crystals; Celsius
-- is canonical, as everywhere else. All nullable: batches recorded before these
-- columns existed, and kinds that have no seed, carry none.
-- Both chains run this same file.
ALTER TABLE product_batches ADD COLUMN seed_lbs double precision;
ALTER TABLE product_batches ADD COLUMN seed_source text;
ALTER TABLE product_batches ADD COLUMN hold_temp_c double precision;
ALTER TABLE product_batches ADD COLUMN hold_days integer;
ALTER TABLE product_batches ADD CONSTRAINT product_batches_seed_lbs_check
  CHECK (seed_lbs IS NULL OR seed_lbs > 0);
ALTER TABLE product_batches ADD CONSTRAINT product_batches_hold_days_check
  CHECK (hold_days IS NULL OR hold_days > 0);

-- +goose Down
ALTER TABLE product_batches DROP CONSTRAINT IF EXISTS product_batches_hold_days_check;
ALTER TABLE product_batches DROP CONSTRAINT IF EXISTS product_batches_seed_lbs_check;
ALTER TABLE product_batches DROP COLUMN IF EXISTS hold_days;
ALTER TABLE product_batches DROP COLUMN IF EXISTS hold_temp_c;
ALTER TABLE product_batches DROP COLUMN IF EXISTS seed_source;
ALTER TABLE product_batches DROP COLUMN IF EXISTS seed_lbs;
