CREATE TABLE IF NOT EXISTS session_agenda_permissions (
  id integer PRIMARY KEY CHECK (id = 1),
  prepare_roles jsonb NOT NULL DEFAULT '["admin"]'::jsonb CHECK (jsonb_typeof(prepare_roles) = 'array'),
  review_roles jsonb NOT NULL DEFAULT '["admin"]'::jsonb CHECK (jsonb_typeof(review_roles) = 'array'),
  publish_roles jsonb NOT NULL DEFAULT '["admin"]'::jsonb CHECK (jsonb_typeof(publish_roles) = 'array'),
  updated_by varchar,
  updated_at timestamp NOT NULL DEFAULT now()
);

INSERT INTO session_agenda_permissions(id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;
