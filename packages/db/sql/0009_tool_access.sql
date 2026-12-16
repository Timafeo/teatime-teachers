CREATE TABLE IF NOT EXISTS tool_access (
  organization_id uuid NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
  tool_id text NOT NULL,
  blocked boolean NOT NULL DEFAULT false,
  PRIMARY KEY (organization_id, tool_id)
);
