import type { z } from "zod";
import type { reviewSessionAiSchema, SessionAiDraft, SessionAiWorkspace, SessionAudio } from "../../shared/sessionAi";
import type { PanelSql } from "../sessionCouncilorPanel/repository";
import { json } from "./dossier";
import { SessionReportConflictError } from "./domain";

const audioRecord = (r: any): SessionAudio => ({
  id:r.id,eventId:r.event_id,fileName:r.file_name,mimeType:r.mime_type,bytes:r.bytes,
  createdBy:r.created_name,createdAt:r.created_at,generating:r.generating === true,
});
const draftRecord = (r: any): SessionAiDraft => ({
  id:r.id,audioId:r.audio_id,eventId:r.event_id,revision:r.revision,
  transcript:r.transcript,summary:r.summary,originalTranscript:r.original_transcript,originalSummary:r.original_summary,
  provider:r.provider,model:r.model,createdBy:r.created_name,createdAt:r.created_at,
  reviewedBy:r.reviewed_name,reviewedAt:r.reviewed_at,history:r.history,
});
const busy = "generation_token IS NOT NULL AND generation_started_at > clock_timestamp()-interval '10 minutes'";

/** Deliberately has no write access to official facts, minutes or publication workflows. */
export class SessionAiRepository {
  constructor(private sql: PanelSql) {}
  async sessionExists(eventId: number) {
    const rows=await this.sql(`SELECT jsonb_build_object('found',EXISTS(
      SELECT 1 FROM events e JOIN session_agendas a ON a.event_id=e.id WHERE e.id=$1
    )) AS result`,[eventId]);
    return json(rows[0]?.result)?.found === true;
  }
  async workspace(eventId: number): Promise<SessionAiWorkspace> {
    const rows=await this.sql(`SELECT jsonb_build_object(
      'audio',COALESCE((SELECT jsonb_agg(to_jsonb(a) - 'file_path' - 'generation_token' ORDER BY id DESC)
        FROM (SELECT *,(${busy}) AS generating FROM session_audio_assets WHERE event_id=$1) a),'[]'::jsonb),
      'drafts',COALESCE((SELECT jsonb_agg(to_jsonb(d) ORDER BY id DESC) FROM session_ai_drafts d WHERE event_id=$1),'[]'::jsonb)
    ) AS result`,[eventId]);
    const result=json(rows[0]?.result);
    return {audio:(result?.audio ?? []).map(audioRecord),drafts:(result?.drafts ?? []).map(draftRecord)};
  }
  async addAudio(eventId: number, actorId: string, file: {path:string;fileName:string;mimeType:string;bytes:number}) {
    const rows=await this.sql(`WITH saved AS (
      INSERT INTO session_audio_assets(event_id,file_path,file_name,mime_type,bytes,created_by,created_name)
      SELECT $1,$3,$4,$5,$6,u.id,u.name FROM users u
      WHERE u.id=$2 AND u.is_active=true AND EXISTS(SELECT 1 FROM session_agendas WHERE event_id=$1)
      RETURNING *
    ) SELECT (SELECT to_jsonb(saved) FROM saved) AS result`,[eventId,actorId,file.path,file.fileName,file.mimeType,file.bytes]);
    const row=json(rows[0]?.result);
    if (!row) throw new SessionReportConflictError("Não foi possível vincular o áudio à sessão.");
    return audioRecord(row);
  }
  async audio(eventId:number,audioId:number) {
    const rows=await this.sql(`SELECT (SELECT to_jsonb(a) FROM session_audio_assets a WHERE event_id=$1 AND id=$2) AS result`,[eventId,audioId]);
    return json(rows[0]?.result);
  }
  async claim(eventId:number,audioId:number,token:string) {
    const rows=await this.sql(`WITH claimed AS (
      UPDATE session_audio_assets SET generation_token=$3::uuid,generation_started_at=clock_timestamp()
      WHERE event_id=$1 AND id=$2 AND NOT (COALESCE((${busy}),false)) RETURNING *
    ) SELECT (SELECT to_jsonb(claimed) FROM claimed) AS result`,[eventId,audioId,token]);
    const row=json(rows[0]?.result);
    if (!row) throw new SessionReportConflictError("Áudio indisponível ou já em processamento. Atualize a lista; após uma interrupção, aguarde até 10 minutos.");
    return row;
  }
  async release(eventId:number,audioId:number,token:string) {
    await this.sql(`WITH released AS (
      UPDATE session_audio_assets SET generation_token=NULL,generation_started_at=NULL
      WHERE event_id=$1 AND id=$2 AND generation_token=$3::uuid RETURNING id
    ) SELECT count(*) FROM released`,[eventId,audioId,token]);
  }
  async generated(eventId:number,audioId:number,actorId:string,token:string,result:{transcript:string;summary:string;model:string}) {
    const rows=await this.sql(`WITH claimed AS (
      UPDATE session_audio_assets SET generation_token=NULL,generation_started_at=NULL
      WHERE event_id=$1 AND id=$2 AND generation_token=$4::uuid RETURNING id
    ), saved AS (
      INSERT INTO session_ai_drafts(event_id,audio_id,transcript,summary,original_transcript,original_summary,
        provider,model,created_by,created_name)
      SELECT $1,claimed.id,$5,$6,$5,$6,'Google Gemini',$7,u.id,u.name FROM claimed CROSS JOIN users u
      WHERE u.id=$3 AND u.is_active=true RETURNING *
    ) SELECT (SELECT to_jsonb(saved) FROM saved) AS result`,[eventId,audioId,actorId,token,result.transcript,result.summary,result.model]);
    const row=json(rows[0]?.result);
    if (!row) throw new SessionReportConflictError("O processamento expirou ou a conta foi desativada. Nenhuma ata foi alterada.");
    return draftRecord(row);
  }
  async review(eventId:number,draftId:number,actorId:string,input:z.infer<typeof reviewSessionAiSchema>) {
    const rows=await this.sql(`WITH saved AS (
      UPDATE session_ai_drafts d SET transcript=$5,summary=$6,revision=d.revision+1,
        reviewed_by=CASE WHEN $7::boolean THEN u.id ELSE NULL END,
        reviewed_name=CASE WHEN $7::boolean THEN u.name ELSE NULL END,
        reviewed_at=CASE WHEN $7::boolean THEN clock_timestamp() ELSE NULL END,
        history=d.history||jsonb_build_array(jsonb_build_object(
          'actor',u.name,'at',clock_timestamp(),'revision',d.revision+1,'reviewed',$7::boolean,'transcript',$5::text,'summary',$6::text))
      FROM users u WHERE d.event_id=$1 AND d.id=$2 AND d.revision=$4 AND u.id=$3 AND u.is_active=true
      RETURNING d.*
    ) SELECT (SELECT to_jsonb(saved) FROM saved) AS result`,[eventId,draftId,actorId,input.expectedRevision,input.transcript,input.summary,input.reviewed]);
    const row=json(rows[0]?.result);
    if (!row) throw new SessionReportConflictError("Este rascunho foi alterado por outra pessoa. Atualize antes de salvar sua revisão.");
    return draftRecord(row);
  }
}
