import type { ExecutionState } from "./sessionExecution";
import type { VotingState } from "./sessionVoting";

export type PublicDisplayMode = "waiting" | "attendance" | "matter" | "speaker" | "voting" | "result" | "suspended" | "finished";
export type PublicDisplaySession = {
  event: { eventNumber: number; eventDate: string; eventTime: string; category: string; status: string; location: string };
  agendaStatus: string;
  currentItem: {
    id: string; title: string; sectionTitle: string; appreciationType: string;
    ementa?: string; author?: string; turn?: string;
  } | null;
  attendance?: {
    callOpen: boolean; total: number; present: number; minimum: number | null; quorumReached: boolean | null;
  };
  runtime: {
    execution?: Pick<ExecutionState, "status" | "step" | "startedAt" | "endedAt" | "suspendedAt" | "suspendedSeconds"> | null;
    currentItemId: string | null;
    timerStartedAt: string | null; timerElapsedSeconds: number;
    activeVotingRound: { sequence: number } | null;
    votingState?: VotingState & {
      disclosureAuthorized?: boolean;
      reception?: { eligible: number; received: number; notVoted: number;
        participants: Array<{ name: string; received: boolean; source: "electronic" | "manual" | null }> };
      nominalVotes?: Array<{ name: string; choice: "A_FAVOR" | "CONTRA" | "ABSTENCAO" }>;
    } | null;
  };
  activeSpeaker?: {
    name: string; photo: string | null; context: "expediente" | "discussao" | "tribuna" | "explicacoes"; durationSeconds: number;
  } | null;
};

/** Only confirmed public state determines the screen. Never rotate on a client timer. */
export function publicDisplayMode(session: PublicDisplaySession | null): PublicDisplayMode {
  if (!session) return "waiting";
  if (session.runtime.execution?.status === "suspended") return "suspended";
  if (session.runtime.execution?.status === "finished" || session.agendaStatus === "concluida") return "finished";
  if (session.attendance?.callOpen) return "attendance";
  const voting = session.runtime.votingState;
  const current = Boolean(session.currentItem && session.currentItem.id === session.runtime.currentItemId);
  if (current && ["open", "closed", "tallied"].includes(voting?.phase ?? "")) return "voting";
  if (session.activeSpeaker) return "speaker";
  if (current && voting?.phase === "proclaimed" && voting.disclosureAuthorized === true && voting.tally && voting.proclamation) return "result";
  if (current && voting?.phase === "proclaimed") return "voting";
  if (session.runtime.execution?.step === 1) return "attendance";
  if (session.currentItem) return "matter";
  return "waiting";
}
