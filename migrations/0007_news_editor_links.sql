-- Additive migration: existing news and metadata are preserved.
ALTER TABLE news_articles
  ADD COLUMN IF NOT EXISTS councilor_ids varchar[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS event_id integer REFERENCES events(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS news_articles_councilor_ids_idx ON news_articles USING gin(councilor_ids);
CREATE INDEX IF NOT EXISTS news_articles_event_id_idx ON news_articles(event_id);
