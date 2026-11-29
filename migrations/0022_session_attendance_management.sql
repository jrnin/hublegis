CREATE TABLE IF NOT EXISTS session_attendance_operators (
  event_id integer NOT NULL REFERENCES events(id) ON DELETE RESTRICT,
  user_id varchar NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  granted_by varchar NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  granted_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  PRIMARY KEY (event_id, user_id)
);
CREATE INDEX IF NOT EXISTS session_attendance_operators_user_idx
  ON session_attendance_operators(user_id, event_id) WHERE revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS session_attendance_calls (
  id uuid PRIMARY KEY,
  event_id integer NOT NULL REFERENCES events(id) ON DELETE RESTRICT,
  call_type varchar(30) NOT NULL,
  status varchar(12) NOT NULL DEFAULT 'open',
  opened_by varchar NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  opened_at timestamptz NOT NULL DEFAULT now(),
  closed_by varchar REFERENCES users(id) ON DELETE RESTRICT,
  closed_at timestamptz,
  CONSTRAINT session_attendance_call_type_check CHECK (call_type IN (
    'initial', 'intermediate', 'for_voting', 'after_suspension', 'extraordinary', 'final'
  )),
  CONSTRAINT session_attendance_call_status_check CHECK (status IN ('open', 'closed'))
);
CREATE UNIQUE INDEX IF NOT EXISTS session_attendance_one_open_call_uidx
  ON session_attendance_calls(event_id) WHERE status = 'open';
CREATE INDEX IF NOT EXISTS session_attendance_calls_event_idx
  ON session_attendance_calls(event_id, opened_at DESC);

CREATE TABLE IF NOT EXISTS session_attendance_movements (
  id uuid PRIMARY KEY,
  event_id integer NOT NULL REFERENCES events(id) ON DELETE RESTRICT,
  call_id uuid REFERENCES session_attendance_calls(id) ON DELETE RESTRICT,
  user_id varchar NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  movement_type varchar(24) NOT NULL,
  source varchar(16) NOT NULL,
  actor_id varchar NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  reason text,
  corrects_movement_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT session_attendance_movement_type_check CHECK (movement_type IN (
    'present', 'late', 'temporary_exit', 'permanent_exit', 'return', 'absent', 'justified'
  )),
  CONSTRAINT session_attendance_movement_source_check CHECK (source IN ('self', 'operator', 'system')),
  CONSTRAINT session_attendance_movement_correction_fk
    FOREIGN KEY (corrects_movement_id) REFERENCES session_attendance_movements(id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS session_attendance_movements_event_idx
  ON session_attendance_movements(event_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS session_attendance_movements_user_idx
  ON session_attendance_movements(user_id, event_id, occurred_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS session_attendance_one_correction_uidx
  ON session_attendance_movements(corrects_movement_id) WHERE corrects_movement_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS session_attendance_one_self_confirmation_per_call_uidx
  ON session_attendance_movements(event_id, call_id, user_id)
  WHERE source = 'self' AND movement_type = 'present' AND call_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS session_attendance_justifications (
  id uuid PRIMARY KEY,
  event_id integer NOT NULL REFERENCES events(id) ON DELETE RESTRICT,
  user_id varchar NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  submitted_by varchar NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  reason text NOT NULL,
  deadline_at timestamptz,
  file_path text,
  file_name varchar(180),
  file_type varchar(120),
  status varchar(12) NOT NULL DEFAULT 'pending',
  decided_by varchar REFERENCES users(id) ON DELETE RESTRICT,
  decided_at timestamptz,
  decision_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT session_attendance_justification_status_check CHECK (status IN ('pending', 'approved', 'rejected'))
);
CREATE INDEX IF NOT EXISTS session_attendance_justifications_event_idx
  ON session_attendance_justifications(event_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS session_attendance_justifications_user_idx
  ON session_attendance_justifications(user_id, created_at DESC);
