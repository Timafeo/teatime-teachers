CREATE TABLE IF NOT EXISTS published_channel_versions (
  channel text PRIMARY KEY,
  git_sha text NOT NULL,
  image_digest text NOT NULL,
  image_ref text NOT NULL,
  published_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS local_installations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label text NOT NULL,
  credential_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz
);

CREATE TABLE IF NOT EXISTS local_installation_reports (
  installation_id uuid PRIMARY KEY REFERENCES local_installations (id),
  reported_at timestamptz NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  deployment_mode text NOT NULL,
  app_version text NOT NULL,
  image_digest text NOT NULL,
  app_health text NOT NULL,
  updater_health text NOT NULL,
  update_available boolean NOT NULL,
  update_in_progress boolean NOT NULL,
  last_successful_update_at timestamptz,
  last_failed_update_at timestamptz,
  last_failed_update_error text,
  last_successful_heartbeat_at timestamptz
);
