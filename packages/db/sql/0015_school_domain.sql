ALTER TABLE organizations ADD COLUMN IF NOT EXISTS email_domain text;
CREATE UNIQUE INDEX IF NOT EXISTS organizations_email_domain ON organizations (email_domain);
