import { z } from "zod";

export const MAX_SESSION_AUDIO_BYTES = 12 * 1024 * 1024;
export const sessionAiTextSchema = z.object({
  transcript: z.string().trim().min(1).max(180000),
  summary: z.string().trim().min(1).max(20000),
}).strict();
export const reviewSessionAiSchema = sessionAiTextSchema.extend({
  expectedRevision: z.number().int().positive(),
  reviewed: z.boolean(),
}).strict();
export type SessionAudio = {
  id: number; eventId: number; fileName: string; mimeType: string; bytes: number;
  createdBy: string; createdAt: string; generating: boolean;
};
export type SessionAiDraft = {
  id: number; audioId: number; eventId: number; revision: number;
  transcript: string; summary: string; originalTranscript: string; originalSummary: string;
  provider: string; model: string; createdBy: string; createdAt: string;
  reviewedBy: string | null; reviewedAt: string | null;
  history: Array<{ actor: string; at: string; revision: number; reviewed: boolean; transcript: string; summary: string }>;
};
export type SessionAiWorkspace = { audio: SessionAudio[]; drafts: SessionAiDraft[] };
