CREATE TABLE IF NOT EXISTS school_tags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT school_tags_name_len CHECK (char_length(btrim(name)) BETWEEN 1 AND 40)
);

CREATE UNIQUE INDEX IF NOT EXISTS school_tags_org_name ON school_tags (organization_id, lower(name));

CREATE TABLE IF NOT EXISTS member_tags (
  tag_id uuid NOT NULL REFERENCES school_tags (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tag_id, user_id)
);
