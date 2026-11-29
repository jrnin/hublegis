import { z } from "zod";
import type { VotingSnapshot, VotingState } from "./sessionVoting";

export const ballotChoiceSchema = z.enum(["A_FAVOR", "CONTRA", "ABSTENCAO"]);
export type BallotChoice = z.infer<typeof ballotChoiceSchema>;
export function canOpenConfiguredRound(state: VotingState | null | undefined, matchingItem: boolean, hasActiveRound: boolean) {
  return Boolean(matchingItem && !hasActiveRound && state?.phase === "quorum" && state.policy?.mode === "nominal"
    && state.quorum?.verifiedAt && state.quorum.present >= state.quorum.minimum);
}
export const ballotLabels: Record<BallotChoice, string> = { A_FAVOR: "Sim", CONTRA: "Não", ABSTENCAO: "Abstenção" };
export const roundPolicySchema = z.object({
  mode: z.literal("nominal"),
  turn: z.string().trim().min(1, "Selecione o turno da rodada.").max(80),
  versionDocumentId: z.number().int().positive().nullable(),
  rule: z.string().trim().min(3).max(2000),
  basis: z.string().trim().min(3).max(2000),
  abstentionAllowed: z.boolean(),
  abstentionBasis: z.string().trim().max(2000),
  correctionAllowed: z.boolean(),
  correctionBasis: z.string().trim().max(2000),
}).superRefine((p, ctx) => {
  if (p.abstentionAllowed && p.abstentionBasis.length < 3) ctx.addIssue({ code: "custom", path: ["abstentionBasis"], message: "Informe a norma que permite abstenção." });
  if (p.correctionAllowed && p.correctionBasis.length < 3) ctx.addIssue({ code: "custom", path: ["correctionBasis"], message: "Informe a norma que permite correção própria." });
});
export type RoundPolicy = z.infer<typeof roundPolicySchema>;
export const correctBallotSchema = z.object({
  requestId: z.string().uuid(), choice: ballotChoiceSchema,
  expectedVoteRevision: z.number().int().nonnegative(),
  reason: z.string().trim().min(3).max(2000),
}).strict();
export const manualBallotSchema = z.object({
  requestId: z.string().uuid(), userId: z.string().min(1), choice: ballotChoiceSchema,
  reason: z.string().trim().min(3).max(2000),
}).strict();
export type BallotReceipt = {
  id: string; eventId: number; itemId: string; roundId: string; roundSequence: number;
  choice: BallotChoice; receivedAt: string; voteRevision: number;
  source: "electronic" | "manual";
};
export type ElectronicVotingSnapshot = VotingSnapshot & {
  canPreside: boolean;
  currentItem: any | null;
  queue: Array<{ id: string; title: string; ementa: string; appreciationType: string; turn: string; phase: string }>;
  operators: Array<{ id: string; name: string }>;
  rounds: Array<{ id: string; itemId: string; title: string; sequence: number; status: string; invalidated: boolean; openedAt: string; closedAt: string | null; disclosureAuthorized: boolean }>;
  round: null | {
    id: string; sequence: number; status: string; context: {
      agendaRevision: number; item: any; policy: RoundPolicy;
      eligible: Array<{ userId: string; name: string; party: string | null }>;
    };
    received: number; notVoted: number;
    electorate: Array<{ userId: string; name: string; party: string | null; received: boolean; source: string | null; choice?: BallotChoice }>;
    disclosureAuthorized: boolean;
    state?: VotingState;
    records: Array<{ id: string; name: string; operator: string; source: string; reason: string | null; recordedAt: string; voteRevision: number; choice?: BallotChoice; previousChoice?: BallotChoice }>;
  };
};
