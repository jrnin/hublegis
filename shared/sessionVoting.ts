import { z } from "zod";
import { roundPolicySchema, type RoundPolicy } from "./sessionElectronicVoting";

export const votingPhaseLabels = {
  waiting: "Aguardando apreciação",
  presentation: "Apresentação da matéria",
  reading: "Leitura da matéria",
  discussion: "Em discussão",
  quorum: "Verificação de quórum",
  open: "Votação aberta",
  closed: "Votação encerrada",
  tallied: "Resultado apurado",
  proclaimed: "Resultado proclamado",
  postponed: "Adiada",
  withdrawn: "Retirada",
  suspended: "Suspensa",
  annulled: "Anulada",
} as const;
export type VotingPhase = keyof typeof votingPhaseLabels;
export type VotingState = {
  phase: VotingPhase;
  roundId?: string | null;
  previousPhase?: VotingPhase;
  legacy?: boolean;
  policy?: RoundPolicy;
  manualAuthorization?: { operatorId: string; authorizedBy: string; authorizedAt: string; reason: string; basis: string } | null;
  disclosure?: { authorizedBy: string; authorizedAt: string; reason: string };
  newRoundReason?: string;
  disclosureAuthorized?: boolean;
  reception?: { eligible: number; received: number; notVoted: number; participants: Array<{ name: string; received: boolean; source: string | null }> };
  nominalVotes?: Array<{ name: string; choice: "A_FAVOR" | "CONTRA" | "ABSTENCAO" }>;
  reason?: string;
  quorum?: {
    minimum: number; rule: string; basis: string;
    present: number; eligible: number; verifiedAt: string; fingerprint?: string; agendaRevision?: number; itemFingerprint?: string;
  };
  tally?: { favor: number; against: number; total: number; abstention?: number; notVoted?: number; eligible?: number; talliedAt: string };
  proclamation?: { declaration: string; basis: string; proclaimedAt: string };
};
const base = { expectedRevision: z.number().int().nonnegative() };
const reason = z.string().trim().min(3, "Informe o motivo.").max(2000);
export const votingCommandSchema = z.discriminatedUnion("action", [
  z.object({ ...base, action: z.literal("present_item") }),
  z.object({ ...base, action: z.literal("begin_reading") }),
  z.object({ ...base, action: z.literal("configure_round"), policy: roundPolicySchema }),
  z.object({ ...base, action: z.literal("authorize_disclosure"), reason }),
  z.object({ ...base, action: z.literal("authorize_manual"), operatorId: z.string().min(1), reason, basis: reason }),
  z.object({ ...base, action: z.literal("revoke_manual"), reason }),
  z.object({ ...base, action: z.literal("new_round"), reason }),
  z.object({ ...base, action: z.literal("begin_discussion") }),
  z.object({ ...base, action: z.literal("begin_quorum") }),
  z.object({ ...base, action: z.literal("verify_quorum"), minimum: z.number().int().min(1).max(10000), rule: reason, basis: reason }),
  z.object({ ...base, action: z.literal("open_vote") }),
  z.object({ ...base, action: z.literal("close_vote") }),
  z.object({ ...base, action: z.literal("tally_vote") }),
  z.object({ ...base, action: z.literal("proclaim_result"), declaration: reason, basis: reason }),
  z.object({ ...base, action: z.literal("postpone_vote"), reason }),
  z.object({ ...base, action: z.literal("withdraw_vote"), reason }),
  z.object({ ...base, action: z.literal("suspend_vote"), reason }),
  z.object({ ...base, action: z.literal("annul_vote"), reason }),
  z.object({ ...base, action: z.literal("resume_vote"), reason }),
]);
export type VotingCommand = z.infer<typeof votingCommandSchema>;
export type VotingSnapshot = {
  eventId: number;
  currentItemId: string | null;
  revision: number;
  state: VotingState;
  history: Array<{ id: number; action: string; operator: string; createdAt: string; details: Record<string, unknown> }>;
};
export const votingTransitions: Record<VotingCommand["action"], VotingPhase[]> = {
  present_item: ["waiting"],
  begin_reading: ["presentation"],
  configure_round: ["waiting", "presentation", "reading", "discussion", "quorum"],
  authorize_disclosure: ["proclaimed"],
  authorize_manual: ["open"],
  revoke_manual: ["open"],
  new_round: ["proclaimed", "annulled"],
  begin_discussion: ["waiting", "reading"],
  begin_quorum: ["discussion"],
  verify_quorum: ["quorum"],
  open_vote: ["quorum"],
  close_vote: ["open"],
  tally_vote: ["closed"],
  proclaim_result: ["tallied"],
  postpone_vote: ["waiting", "presentation", "reading", "discussion", "quorum"],
  withdraw_vote: ["waiting", "presentation", "reading", "discussion", "quorum"],
  suspend_vote: ["discussion", "quorum", "open"],
  annul_vote: ["open", "closed", "tallied", "proclaimed"],
  resume_vote: ["postponed", "suspended"],
};
