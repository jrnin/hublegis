ALTER TABLE site_popups
  ADD COLUMN IF NOT EXISTS display_size varchar(10) NOT NULL DEFAULT 'medium'
  CHECK (display_size IN ('small', 'medium', 'large'));
