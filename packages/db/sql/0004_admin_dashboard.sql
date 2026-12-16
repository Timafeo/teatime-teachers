ALTER TABLE users ADD COLUMN IF NOT EXISTS privilege text NOT NULL DEFAULT 'teacher';
ALTER TABLE users ADD COLUMN IF NOT EXISTS key_choice text NOT NULL DEFAULT 'organizational';
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_privilege_check;
ALTER TABLE users ADD CONSTRAINT users_privilege_check CHECK (privilege IN ('teacher', 'school_manager', 'teatime_admin'));
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_key_choice_check;
ALTER TABLE users ADD CONSTRAINT users_key_choice_check CHECK (key_choice IN ('personal', 'organizational'));

ALTER TABLE memberships ADD COLUMN IF NOT EXISTS subject text;
ALTER TABLE memberships ADD COLUMN IF NOT EXISTS grade text;
CREATE UNIQUE INDEX IF NOT EXISTS memberships_user ON memberships (user_id);

ALTER TABLE organizations ADD COLUMN IF NOT EXISTS org_key_fail_streak integer NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS admin_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid NOT NULL REFERENCES users (id),
  action text NOT NULL,
  target_label text NOT NULL,
  before_value text,
  after_value text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT admin_actions_action_check CHECK (
    action IN (
      'privilege_change',
      'membership_change',
      'key_rotation',
      'tool_assignment',
      'role_assignment',
      'access_change'
    )
  )
);

CREATE TABLE IF NOT EXISTS organizational_tools (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations (id),
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tool_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tool_id uuid NOT NULL REFERENCES organizational_tools (id),
  organization_id uuid NOT NULL REFERENCES organizations (id),
  subject text,
  grade text,
  created_at timestamptz NOT NULL DEFAULT now()
);
