CREATE TYPE membership_role AS ENUM ('owner', 'admin', 'teacher');
CREATE TYPE subscription_kind AS ENUM ('school_plan', 'teacher_donation');
CREATE TYPE connection_custody AS ENUM ('personal', 'school');
CREATE TYPE message_part_kind AS ENUM ('text', 'image', 'audio');

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  display_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE identities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users (id),
  provider text NOT NULL,
  provider_account_id text NOT NULL,
  password_hash text,
  login_salt text,
  vault_salt text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX identities_provider_account ON identities (provider, provider_account_id);

CREATE TABLE sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users (id),
  token_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations (id),
  user_id uuid NOT NULL REFERENCES users (id),
  role membership_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX memberships_org_user ON memberships (organization_id, user_id);

CREATE TABLE subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid REFERENCES organizations (id),
  user_id uuid REFERENCES users (id),
  kind subscription_kind NOT NULL,
  status text NOT NULL,
  monthly_amount_cents integer,
  stripe_customer_id text,
  stripe_subscription_id text,
  current_period_end timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_type text NOT NULL,
  owner_id uuid NOT NULL,
  provider text NOT NULL,
  label text NOT NULL,
  custody connection_custody NOT NULL,
  ciphertext text NOT NULL,
  nonce text NOT NULL,
  wrapped_dek text,
  kdf_salt text,
  kdf_params jsonb,
  key_version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE egress_nodes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label text NOT NULL,
  hostname text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE organization_egress (
  organization_id uuid PRIMARY KEY REFERENCES organizations (id),
  egress_node_id uuid NOT NULL REFERENCES egress_nodes (id)
);

CREATE TABLE agents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL REFERENCES users (id),
  organization_id uuid REFERENCES organizations (id),
  name text NOT NULL,
  system_prompt text NOT NULL,
  provider text,
  model text,
  reasoning_level text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL REFERENCES users (id),
  organization_id uuid REFERENCES organizations (id),
  title text NOT NULL,
  kind text NOT NULL,
  provider text,
  model text,
  reasoning_level text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE conversation_participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES conversations (id),
  participant_type text NOT NULL,
  participant_id uuid NOT NULL
);

CREATE TABLE messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES conversations (id),
  author_type text NOT NULL,
  author_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE message_parts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid NOT NULL REFERENCES messages (id),
  position integer NOT NULL,
  kind message_part_kind NOT NULL,
  text_content text,
  mime_type text,
  storage_key text
);

CREATE TABLE saved_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users (id),
  tool_id text NOT NULL,
  title text NOT NULL,
  input_snapshot jsonb NOT NULL,
  output_snapshot jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE usage_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users (id),
  organization_id uuid REFERENCES organizations (id),
  connection_id uuid REFERENCES connections (id),
  tool_id text,
  provider text NOT NULL,
  model text,
  input_tokens integer,
  output_tokens integer,
  status text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
