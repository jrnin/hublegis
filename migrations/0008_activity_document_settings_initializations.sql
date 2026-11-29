-- Reference-data initialization state. Apply schema through the normal publish flow.
CREATE TABLE IF NOT EXISTS activity_document_settings_initializations (
  key varchar(80) PRIMARY KEY,
  initialized_at timestamp NOT NULL DEFAULT now()
);
