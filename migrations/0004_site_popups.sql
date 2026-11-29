CREATE TABLE IF NOT EXISTS site_popups (
  id uuid PRIMARY KEY,
  title varchar(180),
  redirect_url varchar(2048),
  image_data text NOT NULL,
  mime_type varchar(30) NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/gif', 'image/webp')),
  file_name varchar(180) NOT NULL,
  file_size integer NOT NULL CHECK (file_size > 0 AND file_size <= 5242880),
  is_active boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS site_popups_one_active ON site_popups (is_active) WHERE is_active = true;