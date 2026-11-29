import { randomUUID } from "node:crypto";
import { executionAllowsLiveSql } from "./executionGuards";
import { votingCommandSchema, votingTransitions, type VotingCommand, type VotingSnapshot, type VotingState } from "../../shared/sessionVoting";
import { secretSessionVotingRule } from "../../shared/sessionVotingRules";
import { SessionPanelConflictError } from "./domain";
import { SessionPanelRepository, type PanelSql, type SessionPanelActor } from "./repository";
import { speakerAuthoritySql } from "./speakers";
import { presidencySql, roundDocumentsSql } from "./ballotSql";

export function transitionVoting(state: VotingState, command: VotingCommand, now = new Date()): VotingState {
  if (!votingTransitions[command.action].includes(state.phase)) {
    throw new SessionPanelConflictError("Esta operação não é permitida no estado atual da matéria.");
  }
  const next = { ...state };
  switch (command.action) {
    case "present_item": next.phase = "presentation"; break;
    case "begin_reading": next.phase = "reading"; break;
    case "configure_round": next.policy = command.policy; delete next.quorum; break;
    case "authorize_disclosure": break;
    case "authorize_manual": break;
    case "revoke_manual": next.manualAuthorization = null; break;
    case "new_round": return { phase: "waiting", newRoundReason: command.reason, policy: state.policy };
    case "begin_discussion": next.phase = "discussion"; break;
    case "begin_quorum": next.phase = "quorum"; delete next.quorum; break;
    case "verify_quorum": next.quorum = { minimum: command.minimum, rule: command.rule, basis: command.basis, present: 0, eligible: 0, verifiedAt: now.toISOString() }; break;
    case "open_vote":
      if (!state.quorum?.verifiedAt || state.quorum.present < state.quorum.minimum) throw new SessionPanelConflictError("Verifique e alcance o quórum configurado para esta votação.");
      next.phase = "open"; next.roundId = randomUUID(); delete next.tally; delete next.proclamation; delete next.legacy; delete next.disclosure; delete next.manualAuthorization; break;
    case "close_vote": next.phase = "closed"; break;
    case "tally_vote": next.phase = "tallied"; break;
    case "proclaim_result":
      if (!state.tally) throw new SessionPanelConflictError("Apure os votos antes de proclamar o resultado.");
      next.phase = "proclaimed";
      next.proclamation = { declaration: command.declaration, basis: command.basis, proclaimedAt: now.toISOString() };
      break;
    case "postpone_vote": next.phase = "postponed"; next.reason = command.reason; break;
    case "withdraw_vote": next.phase = "withdrawn"; next.reason = command.reason; break;
    case "suspend_vote": next.phase = "suspended"; next.previousPhase = state.phase; next.reason = command.reason; break;
    case "annul_vote": next.phase = "annulled"; next.reason = command.reason; break;
    case "resume_vote":
      next.phase = state.phase === "postponed" ? "waiting" : state.previousPhase === "discussion" ? "discussion" : "quorum";
      next.reason = command.reason; delete next.quorum; delete next.tally; delete next.proclamation;
      delete next.roundId; delete next.previousPhase;
      break;
  }
  return next;
}

export class SessionVoting {
  constructor(private sql: PanelSql, private repository: SessionPanelRepository) {}

  async snapshot(eventId: number, actor: SessionPanelActor): Promise<VotingSnapshot> {
    const current = await this.repository.control(eventId, actor, true);
    const rows = await this.sql(`
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', h.id, 'action', h.action, 'operator', u.name, 'createdAt', h.created_at::text, 'details', h.details
      ) ORDER BY h.id), '[]'::jsonb) AS records
      FROM session_panel_control_events h JOIN users u ON u.id = h.actor_id
      WHERE h.event_id = $1 AND h.details->>'itemId' = $2 AND h.details ? 'votingState'
    `, [eventId, current.runtime.currentItemId ?? ""]);
    const history = typeof rows[0]?.records === "string" ? JSON.parse(rows[0].records) : rows[0]?.records;
    if (!Array.isArray(history)) throw new Error("O banco não confirmou o histórico de votação.");
    return {
      eventId, revision: current.runtime.revision, currentItemId: current.runtime.currentItemId,
      state: current.runtime.votingState ?? { phase: "waiting" }, history,
    };
  }

  async command(eventId: number, actor: SessionPanelActor, input: unknown) {
    const command = votingCommandSchema.parse(input);
    const current = await this.repository.control(eventId, actor);
    const state = current.runtime.votingState ?? { phase: "waiting" as const };
    if (current.runtime.revision !== command.expectedRevision) throw new SessionPanelConflictError("A sessão mudou. Atualize antes de continuar.");
    if (!current.event.isActionable || current.agenda.status !== "execucao") throw new SessionPanelConflictError("Esta sessão não permite ações ao vivo.");
    const item = current.agenda.sections.flatMap((s: any) => s.items).find((i: any) => i.id === current.runtime.currentItemId);
    if (!item || item.appreciationType !== "votacao") throw new SessionPanelConflictError("Selecione uma matéria configurada para votação.");
    if (current.runtime.activeSpeakerRequestId && ["begin_quorum", "open_vote"].includes(command.action)) {
      throw new SessionPanelConflictError("Encerre a fala em andamento antes de avançar a votação.");
    }
    const next = transitionVoting(state, command);
    if (command.action === "authorize_disclosure") {
      next.disclosure = { authorizedBy: actor.id, authorizedAt: new Date().toISOString(), reason: command.reason };
    }
    if (command.action === "authorize_manual") {
      next.manualAuthorization = { operatorId: command.operatorId, authorizedBy: actor.id, authorizedAt: new Date().toISOString(), reason: command.reason, basis: command.basis };
    }
    const opening = command.action === "open_vote";
    const invalidate = command.action === "annul_vote" || (command.action === "suspend_vote" && state.phase === "open");
    const closing = command.action === "close_vote" || invalidate;
    const roundMutation = ["close_vote", "tally_vote", "proclaim_result", "annul_vote", "authorize_disclosure", "authorize_manual", "revoke_manual"].includes(command.action) || invalidate;
    const roundId = opening ? next.roundId : state.roundId;
    const rows = await this.sql(`
      WITH locked AS MATERIALIZED (
        SELECT r.*, e.legislature_id, a.revision AS agenda_revision,
          (SELECT item.value FROM jsonb_array_elements(a.sections) section(value),
            jsonb_array_elements(section.value->'items') item(value) WHERE item.value->>'id' = r.current_item_id LIMIT 1) AS item_snapshot
        FROM session_panel_runtime r
        JOIN events e ON e.id = r.event_id JOIN session_agendas a ON a.event_id = e.id
        JOIN legislatures l ON l.id = e.legislature_id AND e.event_date::date BETWEEN l.start_date AND l.end_date
        JOIN users actor ON actor.id = $2 AND actor.is_active = true
        WHERE r.event_id = $1 AND r.revision = $3 AND r.current_item_id = $4
          AND ${executionAllowsLiveSql()}
          AND (r.voting_states->'__execution' IS NULL OR $12 IN ('configure_round','authorize_disclosure','revoke_manual')
            OR r.voting_states->'__execution'->>'step' = '4')
          AND a.status = 'execucao' AND a.revision > 0 AND e.category ILIKE 'Sessão%'
          AND e.event_date::date >= CURRENT_DATE AND e.status IN ('Aberto', 'Andamento')
          AND COALESCE(r.voting_states->r.current_item_id->>'phase', 'waiting') = $5
          AND ${speakerAuthoritySql}
          AND ($14::boolean = false OR CASE
            WHEN $12 = 'authorize_disclosure'
              AND r.voting_states->r.current_item_id->'policy'->>'rule' = $16
            THEN actor.role = 'admin'
            ELSE ${presidencySql}
          END)
          AND ($12 <> 'authorize_manual' OR EXISTS (
            SELECT 1 FROM users target WHERE target.id = $15 AND target.is_active = true AND (
              target.role = 'admin' OR (target.role='councilor' AND target.legislature_id=e.legislature_id AND EXISTS (
                SELECT 1 FROM board_members bm JOIN boards b ON b.id=bm.board_id WHERE bm.user_id=target.id
                  AND b.legislature_id=e.legislature_id AND e.event_date::date BETWEEN b.start_date AND b.end_date
              ))
            )
          ))
          AND EXISTS (
            SELECT 1 FROM jsonb_array_elements(a.sections) section(value),
              jsonb_array_elements(section.value->'items') item(value)
            WHERE item.value->>'id' = r.current_item_id AND item.value->>'appreciationType' = 'votacao'
          )
          AND ($6::boolean = false OR (r.active_voting_round_id IS NULL AND r.active_speaker_request_id IS NULL
            AND NOT EXISTS (SELECT 1 FROM session_panel_voting_rounds v WHERE v.status = 'open')))
        FOR UPDATE OF r
      ), electorate AS MATERIALIZED (
        SELECT count(*)::integer AS eligible,
          count(*) FILTER (WHERE attendance.status = 'Presente')::integer AS present,
          md5(COALESCE(string_agg(u.id || ':' || COALESCE(attendance.status, 'Ausente'), '|' ORDER BY u.id), '')) AS fingerprint,
          COALESCE(jsonb_agg(jsonb_build_object('userId',u.id,'name',u.name,'party',u.partido)
            ORDER BY u.id) FILTER (WHERE attendance.status = 'Presente'), '[]'::jsonb) AS eligible_members
        FROM locked JOIN users u ON u.role = 'councilor' AND u.is_active = true AND u.legislature_id = locked.legislature_id
        LEFT JOIN LATERAL (
          SELECT ea.status FROM event_attendance ea WHERE ea.event_id = locked.event_id AND ea.user_id = u.id
          ORDER BY ea.registered_at DESC NULLS LAST, ea.id DESC LIMIT 1
        ) attendance ON true
      ), valid AS MATERIALIZED (
        SELECT locked.*, electorate.present, electorate.eligible, electorate.fingerprint, electorate.eligible_members,
          (SELECT COALESCE(max(sequence), 0) + 1 FROM session_panel_voting_rounds
           WHERE event_id = locked.event_id AND item_id = locked.current_item_id) AS sequence
        FROM locked CROSS JOIN electorate
        WHERE ($6::boolean = false OR (
          electorate.present >= (locked.voting_states->locked.current_item_id->'quorum'->>'minimum')::integer
          AND electorate.fingerprint = locked.voting_states->locked.current_item_id->'quorum'->>'fingerprint'
          AND (locked.voting_states->locked.current_item_id->'quorum'->>'agendaRevision')::integer = locked.agenda_revision
          AND locked.voting_states->locked.current_item_id->'quorum'->>'itemFingerprint'
            = md5(locked.item_snapshot::text || ${roundDocumentsSql("locked.item_snapshot")}::text)
          AND locked.voting_states->locked.current_item_id->'quorum'->>'verifiedAt' IS NOT NULL
        ))
        AND ($11::boolean = false OR EXISTS (
          SELECT 1 FROM session_panel_voting_rounds vr WHERE vr.id = NULLIF($8::text, '')::uuid
            AND vr.event_id = locked.event_id AND vr.item_id = locked.current_item_id
            AND vr.invalidated = false
            AND (($5 = 'open' AND vr.status = 'open' AND vr.id = locked.active_voting_round_id)
              OR ($5 <> 'open' AND vr.status = 'closed'))
        ))
        AND ($6::boolean = false OR locked.voting_states->locked.current_item_id->'policy'->>'versionDocumentId' IS NULL
          OR EXISTS (
            SELECT 1 FROM jsonb_array_elements(${roundDocumentsSql("locked.item_snapshot")}) doc(value)
            WHERE doc.value->>'id' = locked.voting_states->locked.current_item_id->'policy'->>'versionDocumentId'
          ))
        AND ($6::boolean = false OR length(trim(COALESCE(locked.voting_states->locked.current_item_id->'policy'->>'turn', locked.item_snapshot->>'turn',''))) > 0)
      ), vote_counts AS MATERIALIZED (
        SELECT count(*) FILTER (WHERE choice = 'A_FAVOR')::integer AS favor,
          count(*) FILTER (WHERE choice = 'CONTRA')::integer AS against,
          count(*) FILTER (WHERE choice = 'ABSTENCAO')::integer AS abstention, count(*)::integer AS total,
          COALESCE((SELECT jsonb_array_length(context->'eligible') FROM session_panel_voting_rounds WHERE id=NULLIF($8::text,'')::uuid),0) AS eligible
        FROM session_panel_votes WHERE round_id = NULLIF($8::text, '')::uuid
      ), changed AS (
        UPDATE session_panel_runtime r SET
          voting_states = jsonb_set(r.voting_states, ARRAY[r.current_item_id],
            CASE WHEN $12 = 'verify_quorum' THEN $7::jsonb || jsonb_build_object('quorum',
              ($7::jsonb->'quorum') || jsonb_build_object('present', valid.present, 'eligible', valid.eligible,
                'fingerprint', valid.fingerprint, 'verifiedAt', clock_timestamp()::text,
                'agendaRevision',valid.agenda_revision,'itemFingerprint',md5(valid.item_snapshot::text || ${roundDocumentsSql("valid.item_snapshot")}::text)))
            WHEN $12 = 'tally_vote' THEN $7::jsonb || jsonb_build_object('tally',
              jsonb_build_object('favor', vote_counts.favor, 'against', vote_counts.against, 'abstention', vote_counts.abstention,
                'total', vote_counts.total, 'eligible',vote_counts.eligible,'notVoted',GREATEST(0,vote_counts.eligible-vote_counts.total),'talliedAt', clock_timestamp()::text))
            ELSE $7::jsonb END, true),
          active_voting_round_id = CASE WHEN $6::boolean THEN NULLIF($8::text, '')::uuid
            WHEN $9::boolean THEN NULL ELSE r.active_voting_round_id END,
          revision = r.revision + 1, updated_by = $2, updated_at = clock_timestamp()
        FROM valid CROSS JOIN vote_counts
        WHERE r.event_id = valid.event_id AND r.revision = valid.revision
        RETURNING r.*, valid.sequence, valid.item_snapshot, valid.agenda_revision, valid.eligible_members
      ), opened AS (
        INSERT INTO session_panel_voting_rounds(id, event_id, item_id, sequence, status, opened_by, workflow, context)
        SELECT NULLIF($8::text, '')::uuid, event_id, current_item_id, sequence, 'open', $2,
          voting_states->current_item_id,
          jsonb_build_object('schemaVersion',1,'agendaRevision',agenda_revision,'item',item_snapshot,
            'policy',COALESCE(voting_states->current_item_id->'policy',jsonb_build_object(
              'mode','nominal','turn',COALESCE(item_snapshot->>'turn',''),'versionDocumentId',item_snapshot->'documentId',
              'rule',voting_states->current_item_id->'quorum'->'rule','basis',voting_states->current_item_id->'quorum'->'basis',
              'abstentionAllowed',false,'abstentionBasis','','correctionAllowed',false,'correctionBasis',''
            )),
            'eligible',eligible_members,'documents',${roundDocumentsSql("changed.item_snapshot")},
            'activity',(SELECT jsonb_build_object('id',la.id,'description',la.description,'activityNumber',la.activity_number,
              'activityType',la.activity_type,'filePath',la.file_path,'fileName',la.file_name,'fileType',la.file_type)
              FROM legislative_activities la WHERE la.id=NULLIF(item_snapshot->>'activityId','')::integer),
            'quorum',voting_states->current_item_id->'quorum'
          )
        FROM changed WHERE $6::boolean
        RETURNING id
      ), round_updated AS (
        UPDATE session_panel_voting_rounds vr SET
          status = CASE WHEN $9::boolean THEN 'closed' ELSE vr.status END,
          closed_by = CASE WHEN $9::boolean AND vr.status = 'open' THEN $2 ELSE vr.closed_by END,
          closed_at = CASE WHEN $9::boolean AND vr.closed_at IS NULL THEN clock_timestamp() ELSE vr.closed_at END,
          invalidated = $10::boolean OR vr.invalidated, workflow = changed.voting_states->changed.current_item_id
        FROM changed WHERE $11::boolean AND vr.id = NULLIF($8::text, '')::uuid AND vr.event_id = changed.event_id
        RETURNING vr.id
      ), logged AS (
        INSERT INTO session_panel_control_events(event_id, actor_id, action, revision, details)
        SELECT event_id, $2, $12, revision, $13::jsonb || jsonb_build_object(
          'itemId', current_item_id, 'votingState', voting_states->current_item_id, 'fromPhase', $5)
        FROM changed RETURNING id
      ) SELECT jsonb_build_object('revision', revision) AS record FROM changed
    `, [eventId, actor.id, command.expectedRevision, current.runtime.currentItemId, state.phase,
      opening, JSON.stringify(next), roundId ?? null, closing, invalidate, roundMutation, command.action, JSON.stringify(command),
      ["proclaim_result", "authorize_disclosure", "authorize_manual", "revoke_manual"].includes(command.action),
       command.action === "authorize_manual" ? command.operatorId : "", secretSessionVotingRule]).catch((error: any) => {
      if (error?.code === "23505") throw new SessionPanelConflictError("Já existe uma votação plenária aberta. Atualize a sessão antes de continuar.");
      throw error;
    });
    if (!rows[0]?.record) throw new SessionPanelConflictError("A sessão ou o quórum mudou, ou esta operação não está mais autorizada. Verifique o estado e o quórum novamente.");
    return this.snapshot(eventId, actor);
  }
}

