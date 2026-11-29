// Project only public receipt information. Individual choices and totals remain sealed until the
// configured disclosure authority explicitly releases them after tally/proclamation.
const state = "r.voting_states->r.current_item_id";
const round = `(SELECT vr.context FROM session_panel_voting_rounds vr WHERE vr.id=NULLIF(${state}->>'roundId','')::uuid AND vr.event_id=r.event_id)`;
const released = `(${state}->'disclosure'->>'authorizedAt' IS NOT NULL AND ${state}->>'phase'='proclaimed')`;
export const publicVotingStateSql = `jsonb_build_object(
  'phase',COALESCE(${state}->>'phase','waiting'),
  'disclosureAuthorized',${released},
  'policy',COALESCE(${state}->'policy',${round}->'policy'),
  'quorum',CASE WHEN ${state}->'quorum' IS NULL THEN NULL ELSE jsonb_build_object(
    'minimum',${state}->'quorum'->'minimum','present',${state}->'quorum'->'present',
    'eligible',${state}->'quorum'->'eligible','verifiedAt',${state}->'quorum'->'verifiedAt') END,
  'tally',CASE WHEN ${released} THEN ${state}->'tally' ELSE NULL END,
  'proclamation',CASE WHEN ${released} THEN ${state}->'proclamation' ELSE NULL END,
  'reception',(SELECT jsonb_build_object(
    'eligible',count(*)::integer,'received',count(v.id)::integer,'notVoted',(count(*)-count(v.id))::integer,
    'participants',COALESCE(jsonb_agg(jsonb_build_object('name',member.value->>'name','received',v.id IS NOT NULL,'source',v.source)
      ORDER BY member.value->>'name'),'[]'::jsonb)
    ) FROM jsonb_array_elements(COALESCE(${round}->'eligible','[]'::jsonb)) member(value)
    LEFT JOIN session_panel_votes v ON v.round_id=NULLIF(${state}->>'roundId','')::uuid AND v.user_id=member.value->>'userId'),
  'nominalVotes',CASE WHEN ${released} THEN (
    SELECT COALESCE(jsonb_agg(jsonb_build_object('name',member.value->>'name','choice',v.choice)
      ORDER BY member.value->>'name'),'[]'::jsonb)
    FROM jsonb_array_elements(COALESCE(${round}->'eligible','[]'::jsonb)) member(value)
    JOIN session_panel_votes v ON v.round_id=NULLIF(${state}->>'roundId','')::uuid AND v.user_id=member.value->>'userId'
  ) ELSE '[]'::jsonb END
)`;
