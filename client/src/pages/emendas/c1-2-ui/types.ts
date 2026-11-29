export type AmendmentStatus =
  | "elaboration"
  | "proposition"
  | "approval"
  | "forwarding"
  | "technical_analysis"
  | "technical_impediment"
  | "reallocation"
  | "execution"
  | "completion";

/** C1.2 exposes only the legislative draft state; later stages remain out of scope. */
export type LegislativeDraftStatus = Extract<AmendmentStatus, "elaboration">;

export type Money = {
  amountMinorUnits: number;
  currency: string;
  fractionDigits: number;
};

export type DraftForm = {
  exerciseYear: number;
  number: string;
  authorIds: string[];
  description: string;
  justification: string;
  proposedAmount: string;
  currency: string;
  fractionDigits: number;
  recipient: {
    kind: "individual" | "legal_entity" | "other";
    displayName: string;
    externalReference?: string;
  };
  applicationArea: string;
  destinationObject: string;
};

export type DraftFormState = Omit<DraftForm, "recipient"> & {
  recipient: Omit<DraftForm["recipient"], "kind"> & {
    kind: DraftForm["recipient"]["kind"] | "";
  };
};

export type DraftRecord = Omit<DraftForm, "proposedAmount" | "currency" | "fractionDigits" | "recipient"> & {
  id: string;
  allocationId: string;
  municipalityId: string;
  organizationId: string;
  status: AmendmentStatus;
  proposedAmount: Money;
  recipient: DraftForm["recipient"] & { id: string };
  version: number;
  createdAt: string;
  updatedAt: string;
};

export type DraftHistoryEntry = {
  version: number;
  action: "created" | "updated";
  recordedAt: string;
  actorId: string;
  snapshot: DraftRecord;
};

export type DraftDetail = { record: DraftRecord; history: DraftHistoryEntry[] };

export type DraftListQuery = {
  q: string;
  exerciseYear?: number;
  status?: LegislativeDraftStatus;
  page: number;
  pageSize: number;
};

export type DraftListResult = { items: DraftRecord[]; total: number };

export type DraftReferences = {
  municipality: { id: string; name: string };
  organization: { id: string; name: string };
  exercises: Array<{ year: number; label?: string }>;
  authors: Array<{ id: string; displayName: string }>;
  units: Array<{
    id: string;
    displayName: string;
    recipientKind: DraftForm["recipient"]["kind"];
    externalReference?: string;
  }>;
  currencies: Array<{ code: string; fractionDigits: number }>;
  statuses: Array<{ value: LegislativeDraftStatus; label: string }>;
};

export type ExactMoneyTotal = {
  /** Integer minor units serialized as decimal text to avoid aggregate overflow. */
  amountMinorUnits: string;
  currency: string;
  fractionDigits: number;
};

export type DraftSummary = {
  totalCount: number | null;
  totalProposedByCurrency: ExactMoneyTotal[];
  draftCount: number | null;
  /** Null until the approved state mapping defines this group. */
  inProgressCount: number | null;
  /** Null until the approved state mapping defines this group. */
  completedCount: number | null;
};

export type DraftService = {
  list(query: DraftListQuery): Promise<DraftListResult>;
  detail(id: string): Promise<DraftDetail>;
  references(): Promise<DraftReferences>;
  /** Must aggregate only the trusted institutional scope and approved state groups. */
  summary(): Promise<DraftSummary>;
  create(input: DraftForm): Promise<DraftRecord>;
  update(id: string, expectedVersion: number, input: DraftForm): Promise<DraftRecord>;
};
