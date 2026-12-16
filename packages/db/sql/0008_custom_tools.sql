CREATE TABLE IF NOT EXISTS custom_tools (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  name text NOT NULL,
  button_label text NOT NULL,
  explanation text NOT NULL,
  instructions text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT custom_tools_name_len CHECK (char_length(btrim(name)) BETWEEN 2 AND 80),
  CONSTRAINT custom_tools_button_len CHECK (char_length(btrim(button_label)) BETWEEN 1 AND 40),
  CONSTRAINT custom_tools_explanation_len CHECK (char_length(btrim(explanation)) BETWEEN 2 AND 400),
  CONSTRAINT custom_tools_instructions_len CHECK (char_length(btrim(instructions)) BETWEEN 2 AND 4000)
);

CREATE INDEX IF NOT EXISTS custom_tools_owner ON custom_tools (owner_user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS custom_tool_fields (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tool_id uuid NOT NULL REFERENCES custom_tools (id) ON DELETE CASCADE,
  position integer NOT NULL,
  label text NOT NULL,
  required boolean NOT NULL DEFAULT true,
  CONSTRAINT custom_tool_fields_label_len CHECK (char_length(btrim(label)) BETWEEN 1 AND 80),
  UNIQUE (tool_id, position)
);
