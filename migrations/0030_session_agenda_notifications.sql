CREATE TABLE IF NOT EXISTS session_agenda_notifications (
  id serial PRIMARY KEY,
  agenda_id integer NOT NULL REFERENCES session_agendas(id) ON DELETE CASCADE,
  event_id integer NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  published_document_id integer NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  recipient_user_id varchar NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type varchar NOT NULL DEFAULT 'session_agenda_published'
    CHECK (type = 'session_agenda_published'),
  message text NOT NULL,
  link_path varchar NOT NULL DEFAULT '/gestao-sessoes/painel-vereador',
  recipient_email varchar,
  read_at timestamp,
  email_status varchar NOT NULL DEFAULT 'pending'
    CHECK (email_status IN ('pending', 'sending', 'sent', 'failed', 'blocked', 'uncertain', 'skipped', 'simulated')),
  email_attempts integer NOT NULL DEFAULT 0 CHECK (email_attempts >= 0),
  email_next_attempt_at timestamp NOT NULL DEFAULT now(),
  email_started_at timestamp,
  email_sent_at timestamp,
  email_last_error varchar(240),
  created_at timestamp NOT NULL DEFAULT now(),
  CONSTRAINT session_agenda_notifications_document_user_unique
    UNIQUE (published_document_id, recipient_user_id),
  CONSTRAINT session_agenda_notifications_email_state_check CHECK (
    (email_status <> 'sent' OR email_sent_at IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS session_agenda_notifications_recipient_created_idx
  ON session_agenda_notifications(recipient_user_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS session_agenda_notifications_email_queue_idx
  ON session_agenda_notifications(email_status, email_next_attempt_at, created_at)
  WHERE email_status IN ('pending', 'failed', 'sending');
