CREATE TABLE IF NOT EXISTS session_speaker_recordings (
  id uuid PRIMARY KEY,
  event_id integer NOT NULL REFERENCES events(id) ON DELETE RESTRICT,
  speaker_request_id uuid NOT NULL UNIQUE REFERENCES session_panel_speaker_requests(id) ON DELETE RESTRICT,
  file_path text NOT NULL,
  file_name text NOT NULL,
  mime_type varchar(80) NOT NULL CHECK (mime_type IN ('audio/webm','audio/ogg','audio/mp4')),
  bytes integer NOT NULL CHECK (bytes > 0 AND bytes <= 20971520),
  created_by varchar NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS session_speaker_recordings_event_idx
  ON session_speaker_recordings(event_id, created_at);
