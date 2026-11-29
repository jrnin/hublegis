// Existing sessions are not forcibly migrated. Once adopted into the execution
// engine, all live writes honor its persisted state inside their atomic SQL.
export function executionAllowsLiveSql(alias = "r") {
  return `COALESCE(${alias}.voting_states->'__execution'->>'status', 'running') = 'running'`;
}
export function executionAllowsEventSql(eventAlias = "e") {
  return `NOT EXISTS (SELECT 1 FROM session_panel_runtime execution_runtime
    WHERE execution_runtime.event_id = ${eventAlias}.id
      AND COALESCE(execution_runtime.voting_states->'__execution'->>'status', 'running') <> 'running')`;
}
