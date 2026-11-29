import { z } from "zod";
import type { SessionReportSnapshot } from "./sessionReports";

export type SessionDossier = {
  snapshot: SessionReportSnapshot;
  sourceHash: string;
  execution: {
    startedAt: string | null; endedAt: string | null;
    totalSeconds: number | null; suspendedSeconds: number; effectiveSeconds: number | null;
  };
  quorum: { minimum: number; rule: string; basis: string } | null;
  calls: Array<{ id: string; type: string; openedAt: string; closedAt: string | null; openedBy: string; closedBy: string | null }>;
  movements: Array<{ id: string; callId: string | null; userId: string; name: string; type: string; source: string; occurredAt: string; correctsId: string | null }>;
  rounds: Array<{
    id: string; sequence: number; itemId: string; itemTitle: string; agendaRevision: number | null;
    turn: string | null; mode: string | null; rule: string | null; basis: string | null;
    documentVersions: Array<{ id: number; title?: string; documentNumber?: number; documentType?: string;
      documentDate?: string; description?: string; parentDocumentId?: number | null; filePath?: string; fileName?: string; fileType?: string }>;
    itemSnapshot: Record<string, unknown>;
    quorum: { minimum: number; rule: string; basis: string; present: number; eligible: number; verifiedAt: string } | null;
    eligible: Array<{ name: string; userId: string }>;
    openedAt: string; closedAt: string | null; phase: string; invalidated: boolean;
    reason: string | null; disclosureAuthorized: boolean;
    tally: { favor: number; against: number; abstention?: number; notVoted?: number; total: number } | null;
    proclamation: { declaration: string; basis: string; proclaimedAt: string } | null;
    votes: Array<{ name: string; choice: string; source: string; receivedAt: string }>;
    received: number;
  }>;
  speeches: Array<{ name: string; itemId: string | null; status: string; requestedAt: string; context: string | null; durationSeconds: number | null; elapsedSeconds: number | null }>;
  timeline: Array<{ id: number; action: string; actor: string; at: string; reason: string | null; itemId: string | null }>;
};
export type MinutesStatus = "draft" | "review" | "approved" | "signed" | "published";
export const minutesStatusLabels: Record<MinutesStatus, string> = {
  draft: "Minuta", review: "Em revisão", approved: "Aprovada", signed: "Assinada internamente", published: "Publicada",
};
export type MinutesAudit = {
  requestId: string; action: string; actor: string; at: string; reason: string;
};
export type MinutesVersion = {
  id: number; eventId: number; version: number; revision: number; status: MinutesStatus;
  body: string; snapshot: SessionDossier; contentHash: string; reason: string;
  createdBy: string; createdAt: string; approvedBy: string | null; approvedAt: string | null;
  signedBy: string | null; signedAt: string | null; signedHash: string | null;
  publishedAt: string | null; documentId: number | null; reportDocumentId: number | null; history: MinutesAudit[];
};
export type MinutesWorkspace = { dossier: SessionDossier; versions: MinutesVersion[]; canApprove: boolean };
export const createMinutesSchema = z.object({
  requestId: z.string().uuid(), expectedVersion: z.number().int().positive(),
  sourceHash: z.string().regex(/^[a-f0-9]{64}$/),
  body: z.string().trim().min(20).max(200000),
  reason: z.string().trim().max(2000).default(""),
});
export const minutesCommandSchema = z.object({
  requestId: z.string().uuid(), expectedRevision: z.number().int().positive(),
  action: z.enum(["review", "approve", "sign", "publish"]),
  reason: z.string().trim().min(3).max(2000),
});
export type MinutesCommand = z.infer<typeof minutesCommandSchema>;
export type CreateMinutes = z.infer<typeof createMinutesSchema>;
export type FrequencyRow = {
  userId: string; name: string; recorded: number; present: number; absent: number; justified: number;
};
