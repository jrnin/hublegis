ALTER TABLE session_panel_voting_rounds ADD COLUMN IF NOT EXISTS context jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE session_panel_votes ADD COLUMN IF NOT EXISTS source varchar(16) NOT NULL DEFAULT 'electronic';
ALTER TABLE session_panel_votes ADD COLUMN IF NOT EXISTS recorded_by varchar REFERENCES users(id) ON DELETE RESTRICT;
ALTER TABLE session_panel_votes ADD COLUMN IF NOT EXISTS vote_revision integer NOT NULL DEFAULT 0;
ALTER TABLE session_panel_votes DROP CONSTRAINT IF EXISTS session_panel_votes_choice_check;
ALTER TABLE session_panel_votes DROP CONSTRAINT IF EXISTS session_panel_vote_choice_check;
ALTER TABLE session_panel_votes ADD CONSTRAINT session_panel_vote_choice_check CHECK (choice IN ('A_FAVOR', 'CONTRA', 'ABSTENCAO'));
ALTER TABLE session_panel_votes ADD CONSTRAINT session_panel_vote_source_check CHECK (source IN ('electronic', 'manual'));
ALTER TABLE session_panel_votes ADD CONSTRAINT session_panel_vote_revision_check CHECK (vote_revision >= 0);

CREATE TABLE IF NOT EXISTS session_panel_ballot_records (
  id uuid PRIMARY KEY,
  request_id uuid NOT NULL UNIQUE,
  vote_id uuid NOT NULL REFERENCES session_panel_votes(id) ON DELETE RESTRICT,
  event_id integer NOT NULL REFERENCES events(id) ON DELETE RESTRICT,
  round_id uuid NOT NULL REFERENCES session_panel_voting_rounds(id) ON DELETE RESTRICT,
  user_id varchar NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  actor_id varchar NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  choice varchar(12) NOT NULL CHECK (choice IN ('A_FAVOR', 'CONTRA', 'ABSTENCAO')),
  previous_choice varchar(12),
  source varchar(16) NOT NULL CHECK (source IN ('electronic', 'manual', 'correction')),
  reason text,
  authorization_snapshot jsonb,
  vote_revision integer NOT NULL DEFAULT 0,
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS session_panel_ballot_records_round_idx ON session_panel_ballot_records(round_id, user_id, recorded_at);
