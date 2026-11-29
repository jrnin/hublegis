import { z } from "zod";

export const executionSteps = [
  { id: "opening", label: "Abertura dos trabalhos" },
  { id: "attendance", label: "Registro de presença" },
  { id: "agenda", label: "Apresentação da pauta" },
  { id: "reading", label: "Expediente e leitura" },
  { id: "deliberation", label: "Discussão e votação" },
  { id: "results", label: "Consolidação dos resultados" },
  { id: "minutes", label: "Relatório e minuta da ata" },
  { id: "closing", label: "Encerramento" },
] as const;

export type ExecutionStepId = typeof executionSteps[number]["id"];
export type ExecutionState = {
  status: "prepared" | "running" | "suspended" | "finished";
  step: number;
  startedAt: string | null;
  endedAt: string | null;
  suspendedAt: string | null;
  suspendedSeconds: number;
  steps: Partial<Record<ExecutionStepId, { status: "completed" | "waived"; at: string; reason?: string }>>;
  stepStartedAt: string | null;
};

export function initialExecution(): ExecutionState {
  return { status: "prepared", step: 0, startedAt: null, endedAt: null, suspendedAt: null, suspendedSeconds: 0, steps: {}, stepStartedAt: null };
}

const base = { expectedRevision: z.number().int().nonnegative(), commandId: z.string().uuid() };
const reason = z.string().trim().min(5, "Informe uma justificativa com pelo menos 5 caracteres.").max(2000);
export const executionCommandSchema = z.discriminatedUnion("action", [
  z.object({ ...base, action: z.literal("start") }),
  z.object({ ...base, action: z.literal("advance") }),
  z.object({ ...base, action: z.literal("waive"), reason }),
  z.object({ ...base, action: z.literal("suspend"), reason }),
  z.object({ ...base, action: z.literal("resume"), reason }),
  z.object({ ...base, action: z.literal("finish"), reason }),
  z.object({ ...base, action: z.literal("occurrence"), reason, kind: z.enum(["occurrence", "urgency", "withdrawal", "postponement", "order_inversion"]) }),
]);
export type ExecutionCommand = z.infer<typeof executionCommandSchema>;

export type CommandSessionSummary = {
  id: number; eventNumber: number; category: string; eventDate: string; eventTime: string;
  status: string; location: string; agendaStatus: string | null; itemCount: number; ready: boolean;
};
export type CommandHistoryEntry = {
  id: number; action: string; actor: string; createdAt: string; details: Record<string, unknown>;
};
export type ExecutionSnapshot = {
  control: any;
  execution: ExecutionState;
  revision: number;
  serverTime: string;
  history: CommandHistoryEntry[];
  quorum: { minimum: number; rule: string; basis: string } | null;
  blockers: string[];
};
