CREATE TABLE IF NOT EXISTS session_agendas (
  id serial PRIMARY KEY,
  event_id integer NOT NULL REFERENCES events(id) ON DELETE RESTRICT,
  status varchar NOT NULL DEFAULT 'rascunho'
    CHECK (status IN ('rascunho', 'revisao', 'publicada', 'execucao', 'concluida', 'arquivada', 'cancelada')),
  revision integer NOT NULL DEFAULT 0 CHECK (revision >= 0),
  sections jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(sections) = 'array'),
  published_document_id integer REFERENCES documents(id) ON DELETE RESTRICT,
  created_by varchar NOT NULL,
  updated_by varchar NOT NULL,
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now(),
  CONSTRAINT session_agendas_event_id_unique UNIQUE (event_id)
);

CREATE INDEX IF NOT EXISTS session_agendas_status_idx ON session_agendas(status);

CREATE TABLE IF NOT EXISTS session_agenda_history (
  id serial PRIMARY KEY,
  agenda_id integer NOT NULL REFERENCES session_agendas(id) ON DELETE CASCADE,
  action varchar NOT NULL,
  from_status varchar,
  to_status varchar NOT NULL,
  justification text,
  snapshot jsonb NOT NULL,
  actor_id varchar NOT NULL,
  created_at timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS session_agenda_history_agenda_idx
  ON session_agenda_history(agenda_id, created_at);
