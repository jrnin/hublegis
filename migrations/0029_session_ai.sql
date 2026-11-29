CREATE TABLE IF NOT EXISTS session_audio_assets (
  id serial PRIMARY KEY,
  event_id integer NOT NULL REFERENCES events(id) ON DELETE RESTRICT,
  file_path text NOT NULL,
  file_name text NOT NULL,
  mime_type text NOT NULL,
  bytes integer NOT NULL CHECK (bytes > 0 AND bytes <= 12582912),
  created_by varchar NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  generation_token uuid,
  generation_started_at timestamptz,
  CONSTRAINT session_audio_id_event_key UNIQUE(id,event_id)
);
CREATE TABLE IF NOT EXISTS session_ai_drafts (
  id serial PRIMARY KEY,
  event_id integer NOT NULL REFERENCES events(id) ON DELETE RESTRICT,
  audio_id integer NOT NULL,
  revision integer NOT NULL DEFAULT 1 CHECK(revision > 0),
  transcript text NOT NULL,
  summary text NOT NULL,
  original_transcript text NOT NULL,
  original_summary text NOT NULL,
  provider text NOT NULL,
  model text NOT NULL,
  created_by varchar NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  reviewed_by varchar REFERENCES users(id) ON DELETE RESTRICT,
  reviewed_name text,
  reviewed_at timestamptz,
  history jsonb NOT NULL DEFAULT '[]',
  FOREIGN KEY(audio_id,event_id) REFERENCES session_audio_assets(id,event_id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS session_audio_event_idx ON session_audio_assets(event_id);
CREATE INDEX IF NOT EXISTS session_ai_event_idx ON session_ai_drafts(event_id);
