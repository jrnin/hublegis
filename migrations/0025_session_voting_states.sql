ALTER TABLE session_panel_runtime ADD COLUMN IF NOT EXISTS voting_states jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE session_panel_voting_rounds ADD COLUMN IF NOT EXISTS workflow jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE session_panel_voting_rounds ADD COLUMN IF NOT EXISTS invalidated boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX IF NOT EXISTS session_panel_one_plenary_round_uidx
  ON session_panel_voting_rounds ((true)) WHERE status = 'open';

-- Preserve recorded rounds without fabricating tallies, quorum checks or proclamations.
UPDATE session_panel_runtime runtime SET voting_states = source.states || runtime.voting_states
FROM (
  SELECT event_id, jsonb_object_agg(item_id, jsonb_build_object(
    'phase', CASE WHEN status = 'open' THEN 'open' ELSE 'closed' END,
    'roundId', id, 'legacy', true
  )) AS states
  FROM (
    SELECT DISTINCT ON (event_id, item_id) event_id, item_id, id, status
    FROM session_panel_voting_rounds ORDER BY event_id, item_id, sequence DESC
  ) latest GROUP BY event_id
) source WHERE source.event_id = runtime.event_id;
