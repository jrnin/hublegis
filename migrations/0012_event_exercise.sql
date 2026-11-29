ALTER TABLE events ADD COLUMN IF NOT EXISTS exercise_year integer;
UPDATE events SET exercise_year = EXTRACT(YEAR FROM event_date)::integer WHERE exercise_year IS NULL;
ALTER TABLE events ALTER COLUMN exercise_year SET DEFAULT EXTRACT(YEAR FROM CURRENT_DATE)::integer;
ALTER TABLE events ALTER COLUMN exercise_year SET NOT NULL;
