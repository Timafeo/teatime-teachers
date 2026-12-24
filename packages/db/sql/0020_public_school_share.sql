ALTER TABLE local_installations
  ADD COLUMN IF NOT EXISTS public_name text;

CREATE UNIQUE INDEX IF NOT EXISTS local_installations_public_name_idx
  ON local_installations (public_name)
  WHERE public_name IS NOT NULL;
