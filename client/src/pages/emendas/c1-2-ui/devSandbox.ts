import { isValidExactDecimal } from "./viewModel";
import type {
  DraftDetail,
  DraftForm,
  DraftListQuery,
  DraftRecord,
  DraftReferences,
  DraftService,
  DraftSummary,
} from "./types";

const syntheticReferences: DraftReferences = {
  municipality: { id: "sandbox-municipality", name: "Município fictício — sandbox" },
  organization: { id: "sandbox-chamber", name: "Câmara fictícia — sandbox" },
  exercises: [
    { year: 2026, label: "2026 — demonstração" },
    { year: 2025, label: "2025 — demonstração" },
  ],
  authors: [
    { id: "sandbox-author-001", displayName: "Parlamentar sintético 01" },
    { id: "sandbox-author-002", displayName: "Parlamentar sintético 02" },
  ],
  units: [
    {
      id: "sandbox-unit-001",
      displayName: "Unidade destinatária sintética 01",
      recipientKind: "other",
      externalReference: "sandbox-unit-ref-001",
    },
    {
      id: "sandbox-unit-002",
      displayName: "Unidade destinatária sintética 02",
      recipientKind: "other",
      externalReference: "sandbox-unit-ref-002",
    },
  ],
  currencies: [{ code: "BRL", fractionDigits: 2 }],
  statuses: [{ value: "elaboration", label: "Em elaboração" }],
};

function createSyntheticSeed(): DraftDetail[] {
  const first: DraftRecord = {
    id: "sandbox-amendment-001",
    allocationId: "sandbox-allocation-001",
    municipalityId: syntheticReferences.municipality.id,
    organizationId: syntheticReferences.organization.id,
    exerciseYear: 2026,
    number: "DEMO-001",
    status: "elaboration",
    authorIds: ["sandbox-author-001"],
    description: "Registro fictício para testar a tela de emendas legislativas.",
    justification: "Dado de demonstração. Não representa proposta ou decisão real.",
    proposedAmount: { amountMinorUnits: 125000, currency: "BRL", fractionDigits: 2 },
    recipient: {
      id: "sandbox-unit-001",
      kind: "other",
      displayName: "Unidade destinatária sintética 01",
      externalReference: "sandbox-unit-ref-001",
    },
    applicationArea: "Área sintética",
    destinationObject: "Objeto demonstrativo sem vínculo com orçamento real.",
    version: 1,
    createdAt: "2026-01-10T12:00:00.000Z",
    updatedAt: "2026-01-10T12:00:00.000Z",
  };
  const second: DraftRecord = {
    ...first,
    id: "sandbox-amendment-002",
    allocationId: "sandbox-allocation-002",
    exerciseYear: 2025,
    number: "DEMO-002",
    authorIds: ["sandbox-author-002"],
    description: "Segundo registro fictício para demonstrar busca e filtros.",
    justification: "Dado de demonstração, temporário e mantido somente na memória.",
    proposedAmount: { amountMinorUnits: 420050, currency: "BRL", fractionDigits: 2 },
    recipient: {
      id: "sandbox-unit-002",
      kind: "other",
      displayName: "Unidade destinatária sintética 02",
      externalReference: "sandbox-unit-ref-002",
    },
    destinationObject: "Segundo objeto demonstrativo sem destinação real.",
    version: 2,
    createdAt: "2025-03-20T12:00:00.000Z",
    updatedAt: "2025-03-20T12:00:00.000Z",
  };
  return [
    { record: first, history: [{ version: 1, action: "created", recordedAt: first.createdAt, actorId: "sandbox-actor", snapshot: structuredClone(first) }] },
    {
      record: second,
      history: [
        { version: 1, action: "created", recordedAt: second.createdAt, actorId: "sandbox-actor", snapshot: { ...structuredClone(second), version: 1 } },
        { version: 2, action: "updated", recordedAt: second.updatedAt, actorId: "sandbox-actor", snapshot: structuredClone(second) },
      ],
    },
  ];
}

function exactMinorUnits(decimalText: string, fractionDigits: number): number {
  if (!isValidExactDecimal(decimalText, fractionDigits)) {
    throw new Error("Informe um valor decimal exato para a escala selecionada.");
  }
  const negative = decimalText.startsWith("-");
  const unsigned = negative ? decimalText.slice(1) : decimalText;
  const [whole, fraction = ""] = unsigned.split(".");
  const digits = `${whole}${fraction.padEnd(fractionDigits, "0")}`.replace(/^0+(?=\d)/, "");
  const value = Number(digits);
  if (!Number.isSafeInteger(value)) throw new Error("Valor acima do limite seguro do sandbox.");
  return negative ? -value : value;
}

function clone<T>(value: T): T {
  return structuredClone(value);
}

function validateForm(input: DraftForm, references: DraftReferences) {
  if (!references.exercises.some((exercise) => exercise.year === input.exerciseYear)) {
    throw new Error("Selecione um exercício sintético disponível.");
  }
  if (!input.number.trim() || !input.description.trim() || !input.justification.trim() ||
      !input.applicationArea.trim() || !input.destinationObject.trim()) {
    throw new Error("Preencha os campos obrigatórios do sandbox.");
  }
  if (input.authorIds.length === 0 ||
      input.authorIds.some((id) => !references.authors.some((author) => author.id === id)) ||
      new Set(input.authorIds).size !== input.authorIds.length) {
    throw new Error("Selecione autoria disponível no catálogo sintético.");
  }
  const currency = references.currencies.find((item) =>
    item.code === input.currency && item.fractionDigits === input.fractionDigits,
  );
  if (!currency) throw new Error("Selecione uma moeda sintética disponível.");
  const unit = references.units.find((item) =>
    item.id === input.recipient.externalReference ||
    item.externalReference === input.recipient.externalReference,
  );
  if (!unit || unit.recipientKind !== input.recipient.kind) {
    throw new Error("Selecione uma unidade destinatária sintética disponível.");
  }
  return { currency, unit };
}

export function createDevelopmentSandboxService({
  seed = createSyntheticSeed(),
  now = () => new Date().toISOString(),
  idFactory,
}: {
  seed?: DraftDetail[];
  now?: () => string;
  idFactory?: () => string;
} = {}): DraftService {
  const records = new Map(seed.map((detail) => [detail.record.id, clone(detail)]));
  let sequence = 1;
  const nextId = idFactory ?? (() => `sandbox-amendment-new-${sequence++}`);

  function allRecords() {
    const items: DraftRecord[] = [];
    records.forEach((detail) => items.push(detail.record));
    return items;
  }

  function summary(): DraftSummary {
    const grouped = new Map<string, { amountMinorUnits: number; currency: string; fractionDigits: number }>();
    for (const record of allRecords()) {
      const key = `${record.proposedAmount.currency}|${record.proposedAmount.fractionDigits}`;
      const current = grouped.get(key) ?? {
        amountMinorUnits: 0,
        currency: record.proposedAmount.currency,
        fractionDigits: record.proposedAmount.fractionDigits,
      };
      current.amountMinorUnits += record.proposedAmount.amountMinorUnits;
      if (!Number.isSafeInteger(current.amountMinorUnits)) {
        throw new Error("Total do sandbox excede o intervalo seguro.");
      }
      grouped.set(key, current);
    }
    const items = allRecords();
    return {
      totalCount: items.length,
      totalProposedByCurrency: (() => {
        const totals: DraftSummary["totalProposedByCurrency"] = [];
        grouped.forEach((item) => totals.push({
          amountMinorUnits: String(item.amountMinorUnits),
          currency: item.currency,
          fractionDigits: item.fractionDigits,
        }));
        return totals;
      })(),
      draftCount: items.filter((item) => item.status === "elaboration").length,
      inProgressCount: null,
      completedCount: null,
    };
  }

  return {
    async list(query: DraftListQuery) {
      const needle = query.q.trim().toLocaleLowerCase("pt-BR");
      const filtered = allRecords()
        .filter((record) => query.exerciseYear === undefined || record.exerciseYear === query.exerciseYear)
        .filter((record) => query.status === undefined || record.status === query.status)
        .filter((record) => {
          if (!needle) return true;
          const authorNames = record.authorIds
            .map((id) => syntheticReferences.authors.find((author) => author.id === id)?.displayName ?? "")
            .join(" ");
          return [
            record.number,
            record.description,
            record.justification,
            authorNames,
            record.destinationObject,
            record.recipient.displayName,
          ].join(" ").toLocaleLowerCase("pt-BR").includes(needle);
        })
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      const offset = (query.page - 1) * query.pageSize;
      return { items: clone(filtered.slice(offset, offset + query.pageSize)), total: filtered.length };
    },

    async detail(id: string) {
      const found = records.get(id);
      if (!found) throw new Error("Registro sintético não encontrado.");
      return clone(found);
    },

    async references() {
      return clone(syntheticReferences);
    },

    async summary() {
      return summary();
    },

    async create(input: DraftForm) {
      const { currency, unit } = validateForm(input, syntheticReferences);
      const timestamp = now();
      const id = nextId();
      const record: DraftRecord = {
        id,
        allocationId: `${id}-allocation`,
        municipalityId: syntheticReferences.municipality.id,
        organizationId: syntheticReferences.organization.id,
        exerciseYear: input.exerciseYear,
        number: input.number.trim(),
        status: "elaboration",
        authorIds: [...input.authorIds],
        description: input.description.trim(),
        justification: input.justification.trim(),
        proposedAmount: {
          amountMinorUnits: exactMinorUnits(input.proposedAmount, currency.fractionDigits),
          currency: currency.code,
          fractionDigits: currency.fractionDigits,
        },
        recipient: {
          id: unit.id,
          kind: unit.recipientKind,
          displayName: unit.displayName,
          externalReference: unit.externalReference,
        },
        applicationArea: input.applicationArea.trim(),
        destinationObject: input.destinationObject.trim(),
        version: 1,
        createdAt: timestamp,
        updatedAt: timestamp,
      };
      const entry = { version: 1, action: "created" as const, recordedAt: timestamp, actorId: "sandbox-actor", snapshot: clone(record) };
      records.set(id, { record, history: [entry] });
      return clone(record);
    },

    async update(id: string, expectedVersion: number, input: DraftForm) {
      const current = records.get(id);
      if (!current) throw new Error("Registro sintético não encontrado.");
      if (current.record.status !== "elaboration") {
        throw new Error("Somente rascunhos sintéticos em elaboração podem ser editados.");
      }
      if (current.record.version !== expectedVersion) {
        throw new Error("Conflito de versão no sandbox. Atualize a tela e tente novamente.");
      }
      const { currency, unit } = validateForm(input, syntheticReferences);
      const record: DraftRecord = {
        ...current.record,
        exerciseYear: input.exerciseYear,
        number: input.number.trim(),
        authorIds: [...input.authorIds],
        description: input.description.trim(),
        justification: input.justification.trim(),
        proposedAmount: {
          amountMinorUnits: exactMinorUnits(input.proposedAmount, currency.fractionDigits),
          currency: currency.code,
          fractionDigits: currency.fractionDigits,
        },
        recipient: {
          id: unit.id,
          kind: unit.recipientKind,
          displayName: unit.displayName,
          externalReference: unit.externalReference,
        },
        applicationArea: input.applicationArea.trim(),
        destinationObject: input.destinationObject.trim(),
        version: current.record.version + 1,
        updatedAt: now(),
      };
      const entry = {
        version: record.version,
        action: "updated" as const,
        recordedAt: record.updatedAt,
        actorId: "sandbox-actor",
        snapshot: clone(record),
      };
      records.set(id, { record, history: [...current.history, entry] });
      return clone(record);
    },
  };
}

export const devSandboxDraftService = createDevelopmentSandboxService();
