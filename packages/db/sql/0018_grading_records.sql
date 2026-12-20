CREATE TABLE IF NOT EXISTS grading_schemes (
  user_id uuid NOT NULL REFERENCES users (id),
  scheme_hash text NOT NULL,
  sheet jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, scheme_hash)
);

CREATE TABLE IF NOT EXISTS grading_runs (
  user_id uuid NOT NULL REFERENCES users (id),
  scheme_hash text NOT NULL,
  work_hash text NOT NULL,
  passes jsonb NOT NULL,
  choices jsonb NOT NULL DEFAULT '{}'::jsonb,
  pass_count integer NOT NULL DEFAULT 3,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, scheme_hash, work_hash),
  FOREIGN KEY (user_id, scheme_hash) REFERENCES grading_schemes (user_id, scheme_hash)
);
