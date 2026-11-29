CREATE TABLE IF NOT EXISTS session_attendance_quorums (
  event_id integer PRIMARY KEY REFERENCES events(id) ON DELETE RESTRICT,
  minimum integer NOT NULL CHECK (minimum > 0),
  rule text NOT NULL,
  basis text NOT NULL,
  updated_by varchar NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  updated_at timestamptz NOT NULL DEFAULT now()
);
