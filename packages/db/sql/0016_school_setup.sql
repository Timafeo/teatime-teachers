ALTER TABLE organizations ADD COLUMN IF NOT EXISTS setup_complete boolean NOT NULL DEFAULT true;
