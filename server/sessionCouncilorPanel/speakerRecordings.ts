import { randomUUID } from "node:crypto";
import { MAX_SPEAKER_RECORDING_BYTES } from "../../shared/sessionSpeakers";
import { SessionPanelAccessError, SessionPanelRepository, type PanelSql, type SessionPanelActor } from "./repository";
import { speakerAuthoritySql } from "./speakers";
import { CloudflareR2DocumentFiles, DocumentR2Error } from "../documents/r2Files";

const acceptedMimeTypes = new Set(["audio/webm", "audio/ogg", "audio/mp4"]);
type SpeakerAudioFiles = Pick<CloudflareR2DocumentFiles, "save" | "open" | "remove">;

export class SessionSpeakerRecordingError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = "SessionSpeakerRecordingError";
  }
}

function safeMimeType(value: string) {
  return value.split(";")[0].trim().toLowerCase();
}

function isExpectedAudio(buffer: Buffer, mimeType: string) {
  if (mimeType === "audio/webm") return buffer.length >= 4 && buffer.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
  if (mimeType === "audio/ogg") return buffer.length >= 4 && buffer.toString("ascii", 0, 4) === "OggS";
  if (mimeType === "audio/mp4") return buffer.length >= 8 && buffer.toString("ascii", 4, 8) === "ftyp";
  return false;
}

function recordingFrom(row: any) {
  return {
    id: String(row.id),
    fileName: String(row.file_name),
    mimeType: String(row.mime_type),
    bytes: Number(row.bytes),
    createdAt: String(row.created_at),
  };
}

export class SessionSpeakerRecordings {
  constructor(
    private readonly sql: PanelSql,
    private readonly repository: SessionPanelRepository,
    private readonly files: SpeakerAudioFiles = new CloudflareR2DocumentFiles(),
  ) {}

  async save(eventId: number, requestId: string, actor: SessionPanelActor, file: { buffer: Buffer; mimetype: string }) {
    await this.repository.control(eventId, actor, true);
    const mimeType = safeMimeType(file.mimetype);
    if (!acceptedMimeTypes.has(mimeType) || !isExpectedAudio(file.buffer, mimeType)) {
      throw new DocumentR2Error(400, "A gravação precisa ser um áudio WebM, OGG ou MP4 válido.");
    }
    if (!file.buffer.length || file.buffer.length > MAX_SPEAKER_RECORDING_BYTES) {
      throw new DocumentR2Error(400, "A gravação precisa ter até 20 MiB.");
    }

    const extension = mimeType === "audio/mp4" ? "mp4" : mimeType === "audio/ogg" ? "ogg" : "webm";
    const fileName = `fala-${requestId}.${extension}`;
    const filePath = await this.files.save(file.buffer, mimeType);
    try {
      const id = randomUUID();
      const rows = await this.sql(`
        WITH permitted AS MATERIALIZED (
          SELECT e.id AS event_id, actor.id AS actor_id, actor.name AS actor_name
          FROM events e
          JOIN users actor ON actor.id = $2 AND actor.is_active = true
          WHERE e.id = $1 AND ${speakerAuthoritySql}
        ), saved AS (
          INSERT INTO session_speaker_recordings(
            id, event_id, speaker_request_id, file_path, file_name, mime_type, bytes, created_by, created_name
          )
          SELECT $3::uuid, permitted.event_id, sr.id, $4, $5, $6, $7, permitted.actor_id, permitted.actor_name
          FROM permitted
          JOIN session_panel_speaker_requests sr
            ON sr.event_id = permitted.event_id AND sr.id = $8::uuid
          WHERE sr.status IN ('finished', 'cancelled')
          ON CONFLICT (speaker_request_id) DO NOTHING
          RETURNING *
        )
        SELECT (SELECT to_jsonb(saved) FROM saved) AS result
      `, [eventId, actor.id, id, filePath, fileName, mimeType, file.buffer.length, requestId]);
      const result = rows[0]?.result;
      const row = typeof result === "string" ? JSON.parse(result) : result;
      if (!row) {
        const existingRows = await this.sql(`
          SELECT to_jsonb(recording) AS result
          FROM session_speaker_recordings recording
          WHERE recording.event_id = $1 AND recording.speaker_request_id = $2::uuid
        `, [eventId, requestId]);
        const existingValue = existingRows[0]?.result;
        const existing = typeof existingValue === "string" ? JSON.parse(existingValue) : existingValue;
        if (!existing) throw new SessionSpeakerRecordingError(409, "A fala não foi encerrada ou mudou. Atualize o histórico.");
        try { await this.files.remove(filePath); }
        catch { console.error("Não foi possível limpar uma gravação repetida do armazenamento."); }
        return recordingFrom(existing);
      }
      return recordingFrom(row);
    } catch (error) {
      try { await this.files.remove(filePath); }
      catch { console.error("Não foi possível limpar uma gravação de fala sem registro vinculado."); }
      if ((error as any)?.code === "42P01") {
        throw new SessionSpeakerRecordingError(503, "A estrutura de gravação ainda não está disponível neste ambiente.");
      }
      throw error;
    }
  }

  async open(eventId: number, requestId: string, actor: SessionPanelActor) {
    await this.repository.control(eventId, actor, true);
    let rows: any[];
    try {
      rows = await this.sql(`
        SELECT (SELECT to_jsonb(recording) FROM session_speaker_recordings recording
          JOIN session_panel_speaker_requests sr
            ON sr.id = recording.speaker_request_id AND sr.event_id = recording.event_id
          JOIN events e ON e.id = recording.event_id
          JOIN users actor ON actor.id = $3 AND actor.is_active = true
          WHERE recording.event_id = $1 AND sr.id = $2::uuid AND ${speakerAuthoritySql}
        ) AS result
      `, [eventId, requestId, actor.id]);
    } catch (error: any) {
      if (error?.code === "42P01") {
        throw new SessionSpeakerRecordingError(503, "A estrutura de gravação ainda não está disponível neste ambiente.");
      }
      throw error;
    }
    const value = rows[0]?.result;
    const recording = typeof value === "string" ? JSON.parse(value) : value;
    if (!recording) throw new SessionSpeakerRecordingError(404, "A gravação desta fala não foi encontrada.");
    return { ...recordingFrom(recording), buffer: await this.files.open(recording.file_path) };
  }
}
