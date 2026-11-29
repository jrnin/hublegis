CREATE TABLE IF NOT EXISTS profile_module_access (
  id integer PRIMARY KEY DEFAULT 1 CONSTRAINT profile_module_access_singleton CHECK (id = 1),
  permissions jsonb NOT NULL,
  revision integer NOT NULL DEFAULT 1 CONSTRAINT profile_module_access_revision CHECK (revision > 0),
  updated_by varchar NOT NULL REFERENCES users(id),
  updated_at timestamp NOT NULL DEFAULT now(),
  CONSTRAINT profile_module_access_object CHECK (jsonb_typeof(permissions) = 'object')
);
