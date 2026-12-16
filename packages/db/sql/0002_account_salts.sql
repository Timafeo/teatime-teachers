ALTER TABLE identities ADD COLUMN IF NOT EXISTS login_salt text;
ALTER TABLE identities ADD COLUMN IF NOT EXISTS vault_salt text;
