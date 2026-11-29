CREATE TABLE IF NOT EXISTS session_panel_voting_rounds (
  id uuid PRIMARY KEY,
  event_id integer NOT NULL REFERENCES events(id) ON DELETE RESTRICT,
  item_id varchar(80) NOT NULL,
  sequence integer NOT NULL CHECK (sequence > 0),
  status varchar(12) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  opened_by varchar NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  opened_at timestamptz NOT NULL DEFAULT now(),
  closed_by varchar REFERENCES users(id) ON DELETE RESTRICT,
  closed_at timestamptz,
  UNIQUE(event_id, item_id, sequence)
);
CREATE UNIQUE INDEX IF NOT EXISTS session_panel_one_open_round_event_uidx
  ON session_panel_voting_rounds(event_id) WHERE status = 'open';
CREATE INDEX IF NOT EXISTS session_panel_round_event_idx
  ON session_panel_voting_rounds(event_id, opened_at);

CREATE TABLE IF NOT EXISTS session_panel_runtime (
  event_id integer PRIMARY KEY REFERENCES events(id) ON DELETE RESTRICT,
  current_item_id varchar(80),
  attendance_call_open boolean NOT NULL DEFAULT false,
  speech_requests_open boolean NOT NULL DEFAULT false,
  active_speaker_request_id uuid,
  active_voting_round_id uuid REFERENCES session_panel_voting_rounds(id) ON DELETE RESTRICT,
  timer_started_at timestamptz,
  timer_elapsed_seconds integer NOT NULL DEFAULT 0 CHECK (timer_elapsed_seconds >= 0),
  revision integer NOT NULL DEFAULT 0 CHECK (revision >= 0),
  updated_by varchar NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS session_panel_attendance_confirmations (
  event_id integer NOT NULL REFERENCES events(id) ON DELETE RESTRICT,
  user_id varchar NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  confirmed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(event_id, user_id)
);

CREATE TABLE IF NOT EXISTS session_panel_speaker_requests (
  id uuid PRIMARY KEY,
  event_id integer NOT NULL REFERENCES events(id) ON DELETE RESTRICT,
  user_id varchar NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  item_id varchar(80),
  status varchar(12) NOT NULL DEFAULT 'requested'
    CHECK (status IN ('requested', 'speaking', 'finished', 'cancelled')),
  requested_at timestamptz NOT NULL DEFAULT now(),
  handled_by varchar REFERENCES users(id) ON DELETE RESTRICT,
  handled_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS session_panel_speaker_active_user_uidx
  ON session_panel_speaker_requests(event_id, user_id) WHERE status IN ('requested', 'speaking');
CREATE UNIQUE INDEX IF NOT EXISTS session_panel_one_active_speaker_uidx
  ON session_panel_speaker_requests(event_id) WHERE status = 'speaking';
CREATE INDEX IF NOT EXISTS session_panel_speaker_queue_idx
  ON session_panel_speaker_requests(event_id, status, requested_at);

CREATE TABLE IF NOT EXISTS session_panel_votes (
  id uuid PRIMARY KEY,
  round_id uuid NOT NULL REFERENCES session_panel_voting_rounds(id) ON DELETE RESTRICT,
  event_id integer NOT NULL REFERENCES events(id) ON DELETE RESTRICT,
  item_id varchar(80) NOT NULL,
  user_id varchar NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  choice varchar(12) NOT NULL CHECK (choice IN ('A_FAVOR', 'CONTRA')),
  request_id uuid NOT NULL UNIQUE,
  received_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(round_id, user_id)
);
CREATE INDEX IF NOT EXISTS session_panel_vote_event_item_idx
  ON session_panel_votes(event_id, item_id, received_at);

CREATE TABLE IF NOT EXISTS session_panel_control_events (
  id serial PRIMARY KEY,
  event_id integer NOT NULL REFERENCES events(id) ON DELETE RESTRICT,
  actor_id varchar NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  action varchar(40) NOT NULL,
  revision integer NOT NULL,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS session_panel_control_events_event_idx
  ON session_panel_control_events(event_id, id);
