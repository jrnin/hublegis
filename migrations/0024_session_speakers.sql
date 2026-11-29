ALTER TABLE session_panel_speaker_requests
  ADD COLUMN IF NOT EXISTS speech_state jsonb NOT NULL DEFAULT '{}'::jsonb;
