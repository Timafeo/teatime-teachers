ALTER TABLE connections ADD COLUMN model_ids jsonb;
ALTER TABLE connections ADD COLUMN models_checked_at timestamptz;
