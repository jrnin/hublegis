CREATE TABLE IF NOT EXISTS session_report_versions (
  id serial PRIMARY KEY,
  event_id integer NOT NULL REFERENCES events(id) ON DELETE RESTRICT,
  version integer NOT NULL CHECK (version > 0),
  snapshot jsonb NOT NULL,
  file_path text NOT NULL,
  file_name varchar(180) NOT NULL,
  generated_by varchar NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  generated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT session_report_versions_event_version_uidx UNIQUE (event_id, version)
);

CREATE INDEX IF NOT EXISTS session_report_versions_event_generated_idx
  ON session_report_versions(event_id, generated_at);
