import { createHash } from "node:crypto";
import type { SessionDossier, FrequencyRow } from "../../shared/sessionMinutes";
import type { PanelSql } from "../sessionCouncilorPanel/repository";
import { buildSessionReportSnapshot, stableJson } from "./domain";
import { sessionRecordSql } from "./repository";

export const json = <T = any>(value: any): T => typeof value === "string" ? JSON.parse(value) : value;
export const contentHash = (value: unknown) => createHash("sha256").update(stableJson(value)).digest("hex");
const disclosed = `round.status='closed' AND NOT round.invalidated
  AND round.workflow->'disclosure'->>'authorizedAt' IS NOT NULL
  AND round.workflow->>'phase'='proclaimed'`;

/** One statement gives all source facts the same PostgreSQL snapshot. No runtime clock in the hash. */
export const dossierSql = `
WITH base AS (${sessionRecordSql}), raw AS (
  SELECT jsonb_build_object(
    'base',(SELECT records->0 FROM base),
    'execution',runtime.voting_states->'__execution',
    'quorum',(SELECT jsonb_build_object('minimum',q.minimum,'rule',q.rule,'basis',q.basis)
      FROM session_attendance_quorums q WHERE q.event_id=e.id),
    'calls',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',c.id,'type',c.call_type,
      'openedAt',c.opened_at::text,'closedAt',c.closed_at::text,'openedBy',op.name,'closedBy',cl.name)
      ORDER BY c.opened_at,c.id)
      FROM session_attendance_calls c JOIN users op ON op.id=c.opened_by LEFT JOIN users cl ON cl.id=c.closed_by
      WHERE c.event_id=e.id),'[]'::jsonb),
    'movements',COALESCE((SELECT jsonb_agg(jsonb_build_object(
      'id',m.id,'callId',m.call_id,'userId',m.user_id,'name',u.name,'type',m.movement_type,
      'source',m.source,'occurredAt',m.occurred_at::text,'correctsId',m.corrects_movement_id)
      ORDER BY m.occurred_at,m.id)
      FROM session_attendance_movements m JOIN users u ON u.id=m.user_id WHERE m.event_id=e.id),'[]'::jsonb),
    'rounds',COALESCE((SELECT jsonb_agg(jsonb_build_object(
      'id',round.id,'sequence',round.sequence,'itemId',round.item_id,
      'itemTitle',COALESCE(NULLIF(round.context->'item'->>'title',''),NULLIF(round.context->'item'->>'ementa',''),
        round.context->'activity'->>'description','Matéria da pauta'),
      'agendaRevision',(round.context->>'agendaRevision')::integer,
      'turn',round.context->'policy'->>'turn','mode',round.context->'policy'->>'mode',
      'rule',round.context->'policy'->>'rule','basis',round.context->'policy'->>'basis',
      'itemSnapshot',COALESCE(round.context->'item','{}'::jsonb),
      'quorum',round.context->'quorum',
      'documentVersions',COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'id',d->'id','title',d->'title','documentNumber',d->'documentNumber','documentType',d->'documentType',
        'documentDate',d->'documentDate','description',d->'description','parentDocumentId',d->'parentDocumentId',
        'filePath',d->'filePath','fileName',d->'fileName','fileType',d->'fileType') ORDER BY d->>'id')
        FROM jsonb_array_elements(COALESCE(round.context->'documents','[]'::jsonb)) d),'[]'::jsonb),
      'eligible',COALESCE((SELECT jsonb_agg(jsonb_build_object('userId',member->>'userId','name',member->>'name') ORDER BY member->>'userId')
        FROM jsonb_array_elements(COALESCE(round.context->'eligible','[]'::jsonb)) member),'[]'::jsonb),
      'openedAt',round.opened_at::text,'closedAt',round.closed_at::text,
      'phase',COALESCE(round.workflow->>'phase',round.status),'invalidated',round.invalidated,
      'reason',round.workflow->>'reason','disclosureAuthorized',COALESCE((${disclosed}),false),
      'tally',CASE WHEN ${disclosed} THEN round.workflow->'tally' ELSE NULL END,
      'proclamation',CASE WHEN ${disclosed} THEN round.workflow->'proclamation' ELSE NULL END,
      'received',(SELECT count(*) FROM session_panel_votes vote WHERE vote.round_id=round.id),
      'votes',CASE WHEN ${disclosed} THEN COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'name',COALESCE(member->>'name',voter.name),'choice',vote.choice,'source',vote.source,'receivedAt',vote.received_at::text)
        ORDER BY COALESCE(member->>'name',voter.name),voter.id)
        FROM session_panel_votes vote JOIN users voter ON voter.id=vote.user_id
        LEFT JOIN LATERAL (SELECT value AS member FROM jsonb_array_elements(COALESCE(round.context->'eligible','[]'::jsonb))
          WHERE value->>'userId'=vote.user_id LIMIT 1) roster ON true
        WHERE vote.round_id=round.id),'[]'::jsonb) ELSE '[]'::jsonb END
    ) ORDER BY round.opened_at,round.id)
      FROM session_panel_voting_rounds round WHERE round.event_id=e.id),'[]'::jsonb),
    'speeches',COALESCE((SELECT jsonb_agg(jsonb_build_object(
      'name',u.name,'itemId',sr.item_id,'status',sr.status,'requestedAt',sr.requested_at::text,
      'context',sr.speech_state->>'context','durationSeconds',(sr.speech_state->>'durationSeconds')::integer,
      'elapsedSeconds',(sr.speech_state->>'elapsedSeconds')::integer
    ) ORDER BY sr.requested_at,sr.id)
      FROM session_panel_speaker_requests sr JOIN users u ON u.id=sr.user_id
      WHERE sr.event_id=e.id),'[]'::jsonb),
    'timeline',COALESCE((SELECT jsonb_agg(jsonb_build_object(
      'id',h.id,'action',h.action,'actor',u.name,'at',h.created_at::text,
      'reason',h.details->>'reason','itemId',h.details->>'itemId'
    ) ORDER BY h.created_at,h.id)
      FROM session_panel_control_events h JOIN users u ON u.id=h.actor_id WHERE h.event_id=e.id),'[]'::jsonb)
  ) AS record FROM events e LEFT JOIN session_panel_runtime runtime ON runtime.event_id=e.id WHERE e.id=$1
)
SELECT jsonb_build_object('record',(SELECT record FROM raw),
 'sourceHash',(SELECT encode(sha256(convert_to(record::text,'UTF8')),'hex') FROM raw)) AS result
`;

export class SessionDossierRepository {
  constructor(private sql: PanelSql) {}
  async load(eventId: number): Promise<SessionDossier | null> {
    const rows = await this.sql(dossierSql, [eventId]);
    const result = json(rows[0]?.result);
    const data = result?.record;
    if (!data?.base) return null;
    const start = data.execution?.startedAt ?? null, end = data.execution?.endedAt ?? null;
    const total = start && end ? Math.max(0, Math.floor((Date.parse(end) - Date.parse(start)) / 1000)) : null;
    const suspended = Math.max(0, Number(data.execution?.suspendedSeconds ?? 0));
    return {
      snapshot: buildSessionReportSnapshot(data.base), sourceHash: result.sourceHash,
      execution: { startedAt: start, endedAt: end, totalSeconds: total, suspendedSeconds: suspended,
        effectiveSeconds: total === null ? null : Math.max(0, total - suspended) },
      quorum: data.quorum, calls: data.calls, movements: data.movements, rounds: data.rounds,
      speeches: data.speeches, timeline: data.timeline,
    };
  }

  async frequency(from: string, to: string, name: string): Promise<FrequencyRow[]> {
    const rows = await this.sql(`
      SELECT COALESCE(jsonb_agg(to_jsonb(records) ORDER BY records.name,records."userId"),'[]'::jsonb) AS records FROM (
        SELECT latest.user_id AS "userId",u.name,count(*)::integer AS recorded,
          count(*) FILTER(WHERE latest.status='Presente')::integer AS present,
          count(*) FILTER(WHERE latest.status='Ausente')::integer AS absent,
          count(*) FILTER(WHERE latest.status IN ('Justificado','Justificada'))::integer AS justified
        FROM (
          SELECT DISTINCT ON (ea.event_id,ea.user_id) ea.user_id,ea.status,ea.event_id
          FROM event_attendance ea JOIN events e ON e.id=ea.event_id
          JOIN session_agendas a ON a.event_id=e.id
          LEFT JOIN session_panel_runtime runtime ON runtime.event_id=e.id
          WHERE a.status IN ('concluida','arquivada') AND a.revision>0 AND a.published_document_id IS NOT NULL
            AND (runtime.voting_states->'__execution' IS NULL OR runtime.voting_states->'__execution'->>'status'='finished')
            AND ($1::text='' OR e.event_date::date>=NULLIF($1,'')::date)
            AND ($2::text='' OR e.event_date::date<=NULLIF($2,'')::date)
            AND e.category ILIKE 'Sessão%'
          ORDER BY ea.event_id,ea.user_id,ea.registered_at DESC NULLS LAST,ea.id DESC
        ) latest JOIN users u ON u.id=latest.user_id WHERE u.name ILIKE '%'||$3||'%'
        GROUP BY latest.user_id,u.name
      ) records`, [from,to,name]);
    return json(rows[0]?.records) ?? [];
  }
}
