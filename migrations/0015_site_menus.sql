CREATE TABLE IF NOT EXISTS site_menu_configuration (
  id integer PRIMARY KEY CHECK (id = 1),
  revision integer NOT NULL DEFAULT 0,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_by integer,
  updated_at timestamp NOT NULL DEFAULT now()
);
