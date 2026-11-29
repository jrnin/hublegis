import { z } from "zod";

export const speechContexts = {
  expediente: "Expediente",
  discussao: "Discussão",
  tribuna: "Tribuna",
  explicacoes: "Explicações pessoais",
} as const;
export const MAX_SPEAKER_RECORDING_BYTES = 20 * 1024 * 1024;
export type SpeakerRecording = {
  id: string;
  fileName: string;
  mimeType: string;
  bytes: number;
  createdAt: string;
};
export const speechContextSchema = z.enum(["expediente", "discussao", "tribuna", "explicacoes"]);
const base = { expectedRevision: z.number().int().nonnegative() };
const requestId = z.string().uuid();
const reason = z.string().trim().min(3, "Informe o motivo.").max(2000);
export const speakerCommandSchema = z.discriminatedUnion("action", [
  z.object({ ...base, action: z.literal("grant_speaker"), requestId }),
  z.object({
    ...base,
    action: z.literal("assign_speaker"),
    councilorId: z.string().trim().min(1).max(128),
    context: speechContextSchema,
    durationSeconds: z.number().int().min(1).max(14400),
  }),
  z.object({ ...base, action: z.literal("start_speaker"), requestId }),
  z.object({ ...base, action: z.literal("pause_speaker"), requestId }),
  z.object({ ...base, action: z.literal("extend_speaker"), requestId, seconds: z.number().int().min(1).max(7200), reason }),
  z.object({ ...base, action: z.literal("finish_speaker"), requestId }),
  z.object({ ...base, action: z.literal("cancel_speaker"), requestId, reason: reason.default("Cancelamento pela autoridade da sessão") }),
  z.object({ ...base, action: z.literal("configure_speaker"), requestId, context: speechContextSchema, durationSeconds: z.number().int().min(1).max(14400) }),
  z.object({ ...base, action: z.literal("reorder_speakers"), requestIds: z.array(requestId).min(1).max(300), reason }),
  z.object({ ...base, action: z.literal("speaker_occurrence"), requestId, reason }),
]);
export type SpeakerCommand = z.infer<typeof speakerCommandSchema>;
export type SpeakerState = {
  context?: keyof typeof speechContexts;
  durationSeconds?: number;
  queueOrder?: number;
  grantedAt?: string | null;
  startedAt?: string | null;
  finishedAt?: string | null;
  elapsedSeconds?: number;
};
export type SpeakerRecord = {
  id: string; name: string; photo: string | null; itemId: string | null;
  status: "requested" | "speaking" | "finished" | "cancelled";
  requestedAt: string; state: SpeakerState;
  recording?: SpeakerRecording | null;
};
