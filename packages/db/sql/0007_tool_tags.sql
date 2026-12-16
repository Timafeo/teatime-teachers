CREATE TABLE IF NOT EXISTS tool_tag_grants (
  organization_id uuid NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
  tool_id text NOT NULL,
  tag_id uuid NOT NULL REFERENCES school_tags (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, tool_id, tag_id),
  CONSTRAINT tool_tag_grants_tool_len CHECK (char_length(tool_id) BETWEEN 1 AND 80)
);
