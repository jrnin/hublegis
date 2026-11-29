import { randomUUID } from "node:crypto";
import { executionAllowsLiveSql } from "./executionGuards";
import { z } from "zod";
import { correctBallotSchema, manualBallotSchema, ballotChoiceSchema, type ElectronicVotingSnapshot } from "../../shared/sessionElectronicVoting";
import { SessionPanelAccessError, SessionPanelRepository, type PanelSql, type SessionPanelActor } from "./repository";
import { SessionPanelConflictError } from "./domain";
import { SessionVoting } from "./voting";
import { presidencySql, roundDocumentsSql } from "./ballotSql";
import { speakerAuthoritySql } from "./speakers";

function json(value: any) { return typeof value === "string" ? JSON.parse(value) : value; }
const submitSchema = z.object({ requestId: z.string().uuid(), choice: ballotChoiceSchema }).strict();

export class SessionBallots {
  constructor(private sql: PanelSql, private repository: SessionPanelRepository) {}

  async snapshot(eventId: number, actor: SessionPanelActor, roundId?: string): Promise<ElectronicVotingSnapshot> {
    const base = await new SessionVoting(this.sql, this.repository).snapshot(eventId, actor);
    const control = await this.repository.control(eventId, actor, true);
    const items = control.agenda.sections.flatMap((s: any) => s.items.map((i: any) => ({ ...i, sectionTitle: s.title })));
    const item = items.find((i: any) => i.id === base.currentItemId) ?? null;
    const rows = await this.sql(`
      SELECT jsonb_build_object(
        'canPreside', ${presidencySql},
        'states', COALESCE(r.voting_states,'{}'::jsonb) - '__execution',
        'rounds',(SELECT COALESCE(jsonb_agg(jsonb_build_object(
          'id',vr.id,'itemId',vr.item_id,'title',COALESCE(NULLIF(vr.context->'item'->>'title',''),'Matéria da pauta'),
          'sequence',vr.sequence,'status',vr.status,'invalidated',vr.invalidated,'openedAt',vr.opened_at::text,
          'closedAt',vr.closed_at::text,'disclosureAuthorized',vr.workflow->'disclosure'->>'authorizedAt' IS NOT NULL
          ) ORDER BY vr.opened_at DESC,vr.sequence DESC),'[]'::jsonb) FROM session_panel_voting_rounds vr WHERE vr.event_id=e.id),
        'documents',${roundDocumentsSql("$3::jsonb")},
        'activity',(SELECT jsonb_build_object('id',la.id,'activityNumber',la.activity_number,'activityType',la.activity_type,
          'description',la.description,'filePath',la.file_path,'fileName',la.file_name,'fileType',la.file_type)
          FROM legislative_activities la WHERE la.id=NULLIF($3::jsonb->>'activityId','')::integer),
        'operators',(SELECT COALESCE(jsonb_agg(jsonb_build_object('id',target.id,'name',target.name) ORDER BY target.name),'[]'::jsonb)
          FROM users target WHERE target.is_active=true AND (target.role='admin' OR (target.role='councilor' AND target.legislature_id=e.legislature_id AND EXISTS (
            SELECT 1 FROM board_members bm JOIN boards b ON b.id=bm.board_id WHERE bm.user_id=target.id
              AND b.legislature_id=e.legislature_id AND e.event_date::date BETWEEN b.start_date AND b.end_date
          )))),
        'round',(SELECT jsonb_build_object('id',vr.id,'sequence',vr.sequence,'status',vr.status,'context',vr.context,'state',vr.workflow,
          'disclosureAuthorized',vr.workflow->'disclosure'->>'authorizedAt' IS NOT NULL,
          'records',(SELECT COALESCE(jsonb_agg(jsonb_build_object(
            'id',br.id,'name',voter.name,'operator',operator.name,'source',br.source,
            'reason',CASE WHEN vr.workflow->'disclosure'->>'authorizedAt' IS NOT NULL THEN br.reason ELSE NULL END,
            'recordedAt',br.recorded_at::text,'voteRevision',br.vote_revision
          ) || CASE WHEN vr.workflow->'disclosure'->>'authorizedAt' IS NOT NULL
            THEN jsonb_build_object('choice',br.choice,'previousChoice',br.previous_choice) ELSE '{}'::jsonb END ORDER BY br.recorded_at),'[]'::jsonb)
            FROM session_panel_ballot_records br JOIN users voter ON voter.id=br.user_id JOIN users operator ON operator.id=br.actor_id WHERE br.round_id=vr.id),
          'electorate',(SELECT COALESCE(jsonb_agg(jsonb_build_object(
            'userId',member.value->>'userId','name',member.value->>'name','party',member.value->>'party',
            'received',v.id IS NOT NULL,'source',v.source
          ) || CASE WHEN vr.workflow->'disclosure'->>'authorizedAt' IS NOT NULL AND v.id IS NOT NULL
            THEN jsonb_build_object('choice',v.choice) ELSE '{}'::jsonb END ORDER BY member.value->>'name'),'[]'::jsonb)
            FROM jsonb_array_elements(COALESCE(vr.context->'eligible','[]'::jsonb)) member(value)
            LEFT JOIN session_panel_votes v ON v.round_id=vr.id AND v.user_id=member.value->>'userId')
          ) FROM session_panel_voting_rounds vr WHERE vr.id=COALESCE(NULLIF($4::text,'')::uuid,NULLIF(r.voting_states->r.current_item_id->>'roundId','')::uuid) AND vr.event_id=e.id)
      ) AS record FROM events e JOIN users actor ON actor.id=$2 AND actor.is_active=true
      LEFT JOIN session_panel_runtime r ON r.event_id=e.id WHERE e.id=$1 AND ${speakerAuthoritySql}
    `, [eventId, actor.id, JSON.stringify(item ?? {}), roundId ?? ""]);
    const data = json(rows[0]?.record);
    if (!data) throw new SessionPanelAccessError(403, "Acesso não autorizado à votação.");
    const withUrls = (file: any, roundId?: string) => {
      if (!file) return null;
      const { filePath, fileType, ...safe } = file;
      const kind = "activityNumber" in file ? "activity" : "document";
      const baseUrl = `/api/session-voting/events/${eventId}${roundId ? `/rounds/${roundId}` : ""}/files/${kind}/${file.id}`;
      return { ...safe, hasFile: Boolean(filePath), viewUrl: filePath ? baseUrl : null, downloadUrl: filePath ? `${baseUrl}?download=true` : null };
    };
    const docs = (data.documents ?? []).map((d: any) => withUrls(d));
    const round = data.round;
    if (round) {
      round.received = round.electorate.filter((m: any) => m.received).length;
      round.notVoted = round.electorate.length - round.received;
      round.context.documents = (round.context.documents ?? []).map((d: any) => withUrls(d, round.id));
      round.context.activity = withUrls(round.context.activity, round.id);
    }
    return {
      ...base, canPreside: data.canPreside === true, operators: data.operators, rounds: data.rounds, round,
      currentItem: item ? { ...item, documentVersions: docs, document: docs.find((d: any) => d.id === item.documentId) ?? null, activity: withUrls(data.activity) } : null,
      queue: items.filter((i: any) => i.appreciationType === "votacao").map((i: any) => ({
        id: i.id, title: i.title || i.ementa || "Matéria da pauta", ementa: i.ementa, appreciationType: i.appreciationType,
        turn: i.turn, phase: data.states[i.id]?.phase ?? "waiting",
      })),
    };
  }

  async submit(eventId: number, actor: SessionPanelActor, raw: unknown, mode: "electronic" | "manual" | "correction" = "electronic") {
    if (!actor.isActive || (mode !== "manual" && actor.role !== "councilor")) throw new SessionPanelAccessError(403, "Conta de vereador ativa necessária.");
    const request = mode === "manual" ? manualBallotSchema.parse(raw) : mode === "correction" ? correctBallotSchema.parse(raw) : submitSchema.parse(raw);
    const userId = "userId" in request ? request.userId : actor.id;
    const reason = "reason" in request ? request.reason : null;
    const expected = "expectedVoteRevision" in request ? request.expectedVoteRevision : 0;
    const voteId = randomUUID();
    const records = await this.sql(`
      WITH locked AS MATERIALIZED (
        SELECT r.event_id,r.current_item_id,r.active_voting_round_id,vr.sequence,vr.context,
          r.voting_states->r.current_item_id->'manualAuthorization' AS authorization_snapshot
        FROM session_panel_runtime r JOIN events e ON e.id=r.event_id
        JOIN session_agendas a ON a.event_id=e.id
        JOIN session_panel_voting_rounds vr ON vr.id=r.active_voting_round_id AND vr.event_id=e.id AND vr.item_id=r.current_item_id
        JOIN users actor ON actor.id=$2 AND actor.is_active=true
        WHERE r.event_id=$1 AND r.voting_states->r.current_item_id->>'phase'='open'
          AND vr.status='open' AND vr.invalidated=false AND vr.context->>'schemaVersion'='1'
          AND vr.context->'policy'->>'mode'='nominal' AND a.status='execucao' AND a.revision>0
          AND a.revision=(vr.context->>'agendaRevision')::integer
          AND e.event_date::date>=CURRENT_DATE AND e.status IN ('Aberto','Andamento') AND e.category ILIKE 'Sessão%'
          AND ${executionAllowsLiveSql()}
          AND EXISTS (SELECT 1 FROM jsonb_array_elements(vr.context->'eligible') member(value) WHERE member.value->>'userId'=$3)
          AND ($5<>'ABSTENCAO' OR (vr.context->'policy'->>'abstentionAllowed'='true' AND length(vr.context->'policy'->>'abstentionBasis')>=3))
          AND (($6<>'manual' AND actor.role='councilor' AND actor.id=$3 AND actor.legislature_id=e.legislature_id)
            OR ($6='manual' AND ${speakerAuthoritySql} AND r.voting_states->r.current_item_id->'manualAuthorization'->>'operatorId'=actor.id
              AND EXISTS (
                SELECT 1 FROM users president JOIN board_members bm ON bm.user_id=president.id
                JOIN boards b ON b.id=bm.board_id WHERE president.id=r.voting_states->r.current_item_id->'manualAuthorization'->>'authorizedBy'
                  AND president.is_active=true AND president.role='councilor' AND bm.role='Presidente'
                  AND b.legislature_id=e.legislature_id AND e.event_date::date BETWEEN b.start_date AND b.end_date
              )))
        FOR UPDATE OF r,vr
      ), prior AS MATERIALIZED (
        SELECT br.*,vr.sequence FROM session_panel_ballot_records br JOIN session_panel_voting_rounds vr ON vr.id=br.round_id
        WHERE br.request_id=$4::uuid AND br.event_id=$1 AND br.user_id=$3 AND br.actor_id=$2 AND br.choice=$5 AND br.source=$6
      ), candidate AS MATERIALIZED (
        SELECT v.* FROM session_panel_votes v JOIN locked ON locked.active_voting_round_id=v.round_id
        WHERE $6='correction' AND v.user_id=$2 AND v.user_id=$3 AND v.vote_revision=$8
          AND v.choice<>$5 AND locked.context->'policy'->>'correctionAllowed'='true'
          AND length(locked.context->'policy'->>'correctionBasis')>=3
          AND NOT EXISTS (SELECT 1 FROM prior)
        FOR UPDATE OF v
      ), inserted AS (
        INSERT INTO session_panel_votes(id,round_id,event_id,item_id,user_id,choice,request_id,source,recorded_by)
        SELECT $7::uuid,active_voting_round_id,event_id,current_item_id,$3,$5,$4::uuid,$6,$2 FROM locked
        WHERE $6 IN ('electronic','manual') AND NOT EXISTS (SELECT 1 FROM prior)
        ON CONFLICT DO NOTHING RETURNING *,NULL::text AS previous_choice
      ), corrected AS (
        UPDATE session_panel_votes v SET choice=$5,vote_revision=v.vote_revision+1
        FROM candidate WHERE v.id=candidate.id AND v.vote_revision=candidate.vote_revision
        RETURNING v.*,candidate.choice::text AS previous_choice
      ), effective AS (
        SELECT * FROM inserted UNION ALL SELECT * FROM corrected
      ), logged AS (
        INSERT INTO session_panel_ballot_records(id,request_id,vote_id,event_id,round_id,user_id,actor_id,choice,previous_choice,source,reason,authorization_snapshot,vote_revision)
        SELECT $9::uuid,$4::uuid,id,event_id,round_id,user_id,$2,choice,previous_choice,$6,NULLIF($10::text,''),
          CASE WHEN $6='manual' THEN (SELECT authorization_snapshot FROM locked) ELSE NULL END,vote_revision FROM effective
        RETURNING *
      )
      SELECT jsonb_build_object('id',br.vote_id,'eventId',br.event_id,'itemId',vr.item_id,'roundId',br.round_id,
        'roundSequence',vr.sequence,'choice',br.choice,'receivedAt',br.recorded_at::text,'voteRevision',br.vote_revision,
        'source',COALESCE((SELECT source FROM effective WHERE id=br.vote_id),(SELECT source FROM session_panel_votes WHERE id=br.vote_id))) AS record
      FROM logged br JOIN session_panel_voting_rounds vr ON vr.id=br.round_id
      UNION ALL
      SELECT jsonb_build_object('id',vote_id,'eventId',event_id,'itemId',(SELECT item_id FROM session_panel_voting_rounds WHERE id=round_id),
        'roundId',round_id,'roundSequence',sequence,'choice',choice,'receivedAt',recorded_at::text,'voteRevision',vote_revision,
        'source',CASE WHEN source='manual' THEN 'manual' ELSE 'electronic' END) FROM prior
    `, [eventId, actor.id, userId, request.requestId, request.choice, mode, voteId, expected, randomUUID(), reason]).catch((error: any) => {
      if (error?.code === "23505") throw new SessionPanelConflictError("Este pedido já foi utilizado. Atualize o comprovante.");
      throw error;
    });
    const receipt = json(records[0]?.record);
    if (!receipt) throw new SessionPanelConflictError("Voto não registrado: confira a rodada aberta, os aptos, a norma e a autorização. Para correção própria, atualize o voto antes de tentar novamente.");
    if (mode === "manual") return { registered: true, id: receipt.id, receivedAt: receipt.receivedAt, source: "manual" };
    return receipt;
  }

  async receipt(eventId: number, actor: SessionPanelActor, requestId: string) {
    if (!actor.isActive || actor.role !== "councilor") throw new SessionPanelAccessError(403, "Conta de vereador ativa necessária.");
    const rows = await this.sql(`
      SELECT jsonb_build_object('id',br.vote_id,'eventId',br.event_id,'itemId',vr.item_id,'roundId',br.round_id,'roundSequence',vr.sequence,
        'choice',br.choice,'receivedAt',br.recorded_at::text,'voteRevision',br.vote_revision,'source',v.source) AS record
      FROM session_panel_ballot_records br JOIN session_panel_voting_rounds vr ON vr.id=br.round_id
      JOIN session_panel_votes v ON v.id=br.vote_id JOIN events e ON e.id=br.event_id
      WHERE br.event_id=$1 AND br.user_id=$2 AND br.request_id=$3::uuid AND e.legislature_id=$4
      UNION ALL
      SELECT jsonb_build_object('id',v.id,'eventId',v.event_id,'itemId',v.item_id,'roundId',v.round_id,'roundSequence',vr.sequence,
        'choice',v.choice,'receivedAt',v.received_at::text,'voteRevision',v.vote_revision,'source',v.source)
      FROM session_panel_votes v JOIN session_panel_voting_rounds vr ON vr.id=v.round_id JOIN events e ON e.id=v.event_id
      WHERE v.event_id=$1 AND v.user_id=$2 AND v.request_id=$3::uuid AND e.legislature_id=$4
        AND NOT EXISTS (SELECT 1 FROM session_panel_ballot_records WHERE request_id=$3::uuid)
    `, [eventId, actor.id, requestId, actor.legislatureId]);
    return json(rows[0]?.record) ?? null;
  }

  async fileSource(eventId: number, actor: SessionPanelActor, kind: string, id: number, roundId?: string) {
    let context: any;
    if (roundId) {
      const rows = await this.sql(`
        SELECT vr.context AS record FROM session_panel_voting_rounds vr JOIN events e ON e.id=vr.event_id
        JOIN users actor ON actor.id=$2 AND actor.is_active=true
        WHERE vr.event_id=$1 AND vr.id=$3::uuid AND (
          (actor.role='councilor' AND actor.legislature_id=e.legislature_id) OR ${speakerAuthoritySql}
        )
      `, [eventId, actor.id, roundId]);
      context = json(rows[0]?.record);
    } else {
      const c = await this.repository.control(eventId, actor);
      const item = c.agenda.sections.flatMap((s: any) => s.items).find((i: any) => i.id===c.runtime.currentItemId) ?? {};
      const rows = await this.sql(`SELECT jsonb_build_object('documents',${roundDocumentsSql("$1::jsonb")},
        'activity',(SELECT jsonb_build_object('id',id,'filePath',file_path,'fileName',file_name,'fileType',file_type)
          FROM legislative_activities WHERE id=NULLIF($1::jsonb->>'activityId','')::integer)) AS record`, [JSON.stringify(item)]);
      context = json(rows[0]?.record);
    }
    const file = kind === "activity" ? context?.activity : context?.documents?.find((d: any) => d.id === id);
    if (!file || Number(file.id) !== id || !file.filePath) throw new SessionPanelAccessError(404, "Arquivo não vinculado à versão desta rodada.");
    return { filePath: file.filePath, fileName: file.fileName || "documento", fileType: file.fileType || "application/octet-stream" };
  }
}
