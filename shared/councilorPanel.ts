import { z } from "zod";
import { speechContextSchema } from "./sessionSpeakers";
import type { VotingState } from "./sessionVoting";
import { ballotChoiceSchema } from "./sessionElectronicVoting";
import type { SessionAgendaSection } from "./sessionAgendas";
import type { ExecutionState } from "./sessionExecution";

const expectedRevision = z.number().int().nonnegative();
const requestId = z.string().uuid();

export const sessionPanelControlCommandSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("open_call"), expectedRevision }),
  z.object({ action: z.literal("close_call"), expectedRevision }),
  z.object({ action: z.literal("open_speech"), expectedRevision }),
  z.object({ action: z.literal("close_speech"), expectedRevision }),
  z.object({ action: z.literal("select_item"), itemId: z.string().trim().min(1).max(80).nullable(), reason: z.string().trim().min(5).max(2000).optional(), expectedRevision }),
  z.object({ action: z.literal("timer_start"), expectedRevision }),
  z.object({ action: z.literal("timer_pause"), expectedRevision }),
  z.object({ action: z.literal("timer_reset"), expectedRevision }),
  z.object({ action: z.literal("open_vote"), expectedRevision }),
  z.object({ action: z.literal("close_vote"), expectedRevision }),
  z.object({ action: z.literal("grant_speaker"), requestId, expectedRevision }),
  z.object({ action: z.literal("finish_speaker"), requestId, expectedRevision }),
  z.object({ action: z.literal("cancel_speaker"), requestId, expectedRevision }),
]);

export const sessionPanelSpeakerRequestSchema = z.object({ requestId, context: speechContextSchema.default("discussao") }).strict();
export const sessionPanelVoteSchema = z.object({
  requestId,
  choice: ballotChoiceSchema,
}).strict();

export type SessionPanelControlCommand = z.infer<typeof sessionPanelControlCommandSchema>;
export type SessionPanelVoteChoice = z.infer<typeof sessionPanelVoteSchema>["choice"];

export type SessionPanelFile = {
  id: number;
  activityId?: number | null;
  documentNumber: number;
  documentType: string;
  category: string | null;
  documentDate: string;
  description: string;
  fileName: string | null;
  hasFile: boolean;
  parentDocumentId: number | null;
  downloadUrl: string | null;
  viewUrl: string | null;
};

export type SessionPanelActivity = {
  id: number;
  activityNumber: number;
  activityType: string;
  exercise: string;
  description: string;
  authors: string[];
  fileName: string | null;
  hasFile: boolean;
  downloadUrl: string | null;
  viewUrl: string | null;
  documents: SessionPanelFile[];
};

export type SessionPanelItem = SessionAgendaSection["items"][number] & {
  activity: SessionPanelActivity | null;
  document: SessionPanelFile | null;
  documentVersions: SessionPanelFile[];
  sectionTitle: string;
};

export type SessionPanelSpeaker = {
  id: string;
  name: string;
  itemId: string | null;
  status: "requested" | "speaking" | "finished" | "cancelled";
  requestedAt: string;
};

export type SessionPanelVoteReceipt = {
  voteRevision?: number;
  source?: "electronic" | "manual";
  id: string;
  eventId: number;
  itemId: string;
  roundId: string;
  roundSequence: number;
  choice: SessionPanelVoteChoice;
  receivedAt: string;
};

export type SessionPanelRuntime = {
  execution?: Pick<ExecutionState, "status" | "step" | "startedAt" | "endedAt" | "suspendedAt" | "suspendedSeconds"> | null;
  votingState?: VotingState | null;
  revision: number;
  currentItemId: string | null;
  attendanceCallOpen: boolean;
  speechRequestsOpen: boolean;
  activeSpeakerRequestId: string | null;
  activeVotingRound: { id: string; sequence: number; itemId: string } | null;
  timerStartedAt: string | null;
  timerElapsedSeconds: number;
  updatedAt: string | null;
};
