import assert from "node:assert/strict";
import test from "node:test";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Router } from "wouter";
import { EmendasListView } from "./EmendasListView";
import { EmendaDetailView } from "./EmendaDetailView";
import { EmendaFormFields } from "./EmendaFormFields";
import type { DraftDetail, DraftFormState, DraftListResult, DraftReferences, DraftSummary } from "./types";

Object.assign(globalThis, { React });

const references: DraftReferences = {
  municipality: { id: "synthetic-municipality", name: "Município sintético" },
  organization: { id: "synthetic-organization", name: "Organização sintética" },
  exercises: [{ year: 2026, label: "Exercício sintético 2026" }],
  authors: [{ id: "synthetic-author", displayName: "Parlamentar sintético" }],
  units: [{
    id: "synthetic-unit",
    displayName: "Unidade sintética",
    recipientKind: "other",
    externalReference: "synthetic-unit-reference",
  }],
  currencies: [{ code: "BRL", fractionDigits: 2 }],
  statuses: [{ value: "elaboration", label: "Em elaboração (teste)" }],
};

const record = {
  id: "00000000-0000-4000-8000-000000000101",
  allocationId: "00000000-0000-4000-8000-000000000102",
  municipalityId: references.municipality.id,
  organizationId: references.organization.id,
  exerciseYear: 2026,
  number: "SYN-001",
  status: "elaboration" as const,
  authorIds: ["synthetic-author"],
  description: "Descrição sintética da proposta.",
  justification: "Justificativa exclusivamente sintética.",
  proposedAmount: { amountMinorUnits: 12345, currency: "BRL", fractionDigits: 2 },
  recipient: { id: "00000000-0000-4000-8000-000000000103", kind: "other" as const, displayName: "Unidade sintética", externalReference: "synthetic-unit-reference" },
  applicationArea: "Área sintética",
  destinationObject: "Objeto sintético de teste.",
  version: 1,
  createdAt: "2026-11-06T12:00:00.000Z",
  updatedAt: "2026-11-06T13:00:00.000Z",
};

const listResult: DraftListResult = { items: [record], total: 1 };
const summary: DraftSummary = {
  totalCount: 1,
  totalProposedByCurrency: [{ amountMinorUnits: "12345", currency: "BRL", fractionDigits: 2 }],
  draftCount: 1,
  inProgressCount: null,
  completedCount: null,
};
const detail: DraftDetail = {
  record,
  history: [{
    version: 1,
    action: "created",
    recordedAt: "2026-11-06T12:00:00.000Z",
    actorId: "synthetic-actor",
    snapshot: record,
  }],
};

test("renders the list with only supplied synthetic institutional data", () => {
  const html = renderToStaticMarkup(
    <Router ssrPath="/emendas">
      <EmendasListView
        result={listResult}
        references={references}
        summary={summary}
        query={{ q: "", page: 1, pageSize: 10 }}
        onFilterChange={() => undefined}
        onPageChange={() => undefined}
      />
    </Router>,
  );
  assert.match(html, /SYN-001/);
  assert.match(html, /Parlamentar sintético/);
  assert.match(html, /Objeto sintético de teste/);
  assert.match(html, /BRL 123,45/);
  assert.match(html, /Em elaboração \(teste\)/);
  assert.match(html, /Atualizada/);
  assert.match(html, /Total de emendas/);
  assert.match(html, /Em tramitação/);
  assert.doesNotMatch(html, /900719/);
});

test("shows unavailable indicators instead of invented state-group totals", () => {
  const html = renderToStaticMarkup(
    <Router ssrPath="/emendas">
      <EmendasListView
        result={{ items: [], total: 0 }}
        references={references}
        summary={{ totalCount: null, totalProposedByCurrency: [], draftCount: null, inProgressCount: null, completedCount: null }}
        query={{ q: "", page: 1, pageSize: 10 }}
        onFilterChange={() => undefined}
        onPageChange={() => undefined}
      />
    </Router>,
  );
  assert.match(html, /Nenhuma emenda encontrada/);
  assert.match(html, /Total de emendas/);
  assert.match(html, /Em tramitação/);
  assert.match(html, /Concluídas/);
  assert.doesNotMatch(html, />0</);
});

test("renders search and filters only from supplied official references", () => {
  const html = renderToStaticMarkup(
    <Router ssrPath="/emendas">
      <EmendasListView
        result={listResult}
        references={references}
        summary={summary}
        query={{ q: "", page: 1, pageSize: 10 }}
        onFilterChange={() => undefined}
        onPageChange={() => undefined}
      />
    </Router>,
  );
  assert.match(html, /Buscar número, autoria, objeto ou destinação/);
  assert.match(html, /Exercício sintético 2026/);
  assert.match(html, /Em elaboração \(teste\)/);
  assert.doesNotMatch(html, /Execução|Análise técnica|Impedimento técnico/);
  assert.doesNotMatch(html, /Todos os exercícios.*2025|2024/);
});

test("renders edit form fields from authorized synthetic references without selecting defaults", () => {
  const empty: DraftFormState = {
    exerciseYear: 0,
    number: "",
    authorIds: [],
    description: "",
    justification: "",
    proposedAmount: "",
    currency: "",
    fractionDigits: 0,
    recipient: { kind: "", displayName: "" },
    applicationArea: "",
    destinationObject: "",
  };
  const html = renderToStaticMarkup(
    <EmendaFormFields form={empty} references={references} onChange={() => undefined} />,
  );
  assert.match(html, /Exercício/);
  assert.match(html, /Autoria parlamentar/);
  assert.match(html, /Moeda e casas decimais/);
  assert.match(html, /Órgão ou unidade destinatária/);
  assert.match(html, /Selecione uma referência/);
  assert.match(html, /Selecione uma unidade oficial/);
  assert.doesNotMatch(html, /<option value="synthetic-author" selected/);
});

test("renders detail and version history, with editing restricted to drafts", () => {
  const html = renderToStaticMarkup(
    <Router ssrPath={`/emendas/${record.id}`}>
      <EmendaDetailView detail={detail} references={references} />
    </Router>,
  );
  assert.match(html, /Descrição sintética da proposta/);
  assert.match(html, /Justificativa exclusivamente sintética/);
  assert.match(html, /Histórico de versões/);
  assert.match(html, /Versão 1/);
  assert.match(html, /Identificador do responsável: synthetic-actor/);
  assert.match(html, /aria-disabled="false"/);
});

test("shows the edit control as unavailable for a non-draft status", () => {
  const nonDraft: DraftDetail = {
    ...detail,
    record: { ...record, status: "execution" },
  };
  const html = renderToStaticMarkup(
    <Router ssrPath={`/emendas/${record.id}`}>
      <EmendaDetailView detail={nonDraft} references={references} />
    </Router>,
  );
  assert.match(html, /aria-disabled="true"/);
  assert.match(html, /Somente registros com situação exatamente/);
  assert.match(html, /Situação sem rótulo validado/);
});
