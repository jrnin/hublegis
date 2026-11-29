import { z } from "zod";

export const sessionAttendanceCallTypeSchema = z.enum([
  "initial",
  "intermediate",
  "for_voting",
  "after_suspension",
  "extraordinary",
  "final",
]);

export const sessionAttendanceMovementTypeSchema = z.enum([
  "present",
  "late",
  "temporary_exit",
  "permanent_exit",
  "return",
  "absent",
  "justified",
]);

export const sessionAttendanceCallSchema = z.object({
  callType: sessionAttendanceCallTypeSchema,
});

export const sessionAttendanceQuorumSchema = z.object({
  minimum: z.number().int().min(1).max(2_147_483_647).nullable(),
  rule: z.string().trim().max(240),
  basis: z.string().trim().max(2000),
}).superRefine((value, context) => {
  const isClearing = value.minimum === null && !value.rule && !value.basis;
  if (!isClearing && (value.minimum === null || !value.rule || !value.basis)) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["minimum"],
      message: "Informe o mínimo, a regra e o fundamento, ou deixe os campos vazios para remover a configuração.",
    });
  }
});

export const sessionAttendanceMovementSchema = z.object({
  userId: z.string().trim().min(1).max(128),
  movementType: sessionAttendanceMovementTypeSchema,
  occurredAt: z.string().datetime().optional(),
  reason: z.string().trim().max(2000).optional(),
}).superRefine((value, context) => {
  if (value.movementType === "justified" && !value.reason?.trim()) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["reason"], message: "Informe o motivo da justificativa." });
  }
});

export const sessionAttendanceCorrectionSchema = z.object({
  userId: z.string().trim().min(1).max(128),
  movementType: sessionAttendanceMovementTypeSchema,
  occurredAt: z.string().datetime().optional(),
  reason: z.string().trim().min(5).max(2000),
});

export const sessionAttendanceJustificationSchema = z.object({
  eventId: z.number().int().positive(),
  reason: z.string().trim().min(5).max(4000),
  deadlineAt: z.string().datetime().optional(),
});

export const sessionAttendanceDecisionSchema = z.object({
  decision: z.enum(["approved", "rejected"]),
  reason: z.string().trim().min(5).max(2000),
});

export type SessionAttendanceCallType = z.infer<typeof sessionAttendanceCallTypeSchema>;
export type SessionAttendanceMovementType = z.infer<typeof sessionAttendanceMovementTypeSchema>;
export type SessionAttendanceQuorum = {
  minimum: number;
  rule: string;
  basis: string;
};
export type SessionAttendanceCall = {
  id: string;
  callType: SessionAttendanceCallType;
  status: "open" | "closed";
  openedAt: string;
  closedAt: string | null;
  openedByName: string;
  closedByName: string | null;
};
export type SessionAttendanceRosterMember = {
  userId: string;
  name: string;
  photoUrl: string | null;
  party: string | null;
  legislatureId: number;
  currentStatus: SessionAttendanceMovementType | null;
  registeredAt: string | null;
  source: "self" | "operator" | "system" | null;
  lastActorName: string | null;
  isOperator: boolean;
};
export type SessionAttendanceJustification = {
  id: string;
  userId: string;
  name: string;
  reason: string;
  deadlineAt: string | null;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
  decidedAt: string | null;
  decisionReason: string | null;
  hasAttachment: boolean;
  fileName: string | null;
};
export type SessionAttendanceHistoryRecord = {
  id: string;
  userId: string;
  name: string;
  movementType: SessionAttendanceMovementType;
  source: "self" | "operator" | "system";
  occurredAt: string;
  actorName: string;
  reason: string | null;
  correctsMovementId: string | null;
};
export type SessionAttendanceControl = {
  event: {
    id: number;
    eventNumber: number;
    eventDate: string;
    eventTime: string;
    category: string;
    status: string;
    legislatureId: number;
    isActionable: boolean;
  };
  currentCall: SessionAttendanceCall | null;
  calls: SessionAttendanceCall[];
  roster: SessionAttendanceRosterMember[];
  history: SessionAttendanceHistoryRecord[];
  justifications: SessionAttendanceJustification[];
  authorizedOperators: Array<{ userId: string; name: string }>;
  canManageOperators: boolean;
  canCloseCall: boolean;
  quorumConfiguration: SessionAttendanceQuorum | null;
  totals: {
    inExercise: number;
    present: number;
    absent: number;
    justified: number;
    quorum: number | null;
    quorumReached: boolean | null;
    quorumRule: string | null;
    percentage: number;
  };
};
