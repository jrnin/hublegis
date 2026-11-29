export const manifestationStateCodes = ["EM_ANALISE", "CONCLUIDO", "CANCELADO"] as const;
export type ManifestationState = typeof manifestationStateCodes[number];

export const manifestationSituations: readonly { code: ManifestationState; label: string }[] = [
  { code: "EM_ANALISE", label: "Em análise" },
  { code: "CONCLUIDO", label: "Concluído" },
  { code: "CANCELADO", label: "Cancelado" },
];

// Old audit records remain intact. Only their presentation is consolidated.
export function manifestationSituationLabel(code: string): string {
  if (["CONCLUIDO", "CONCLUIDA", "ACESSO_CONCEDIDO", "ACESSO_PARCIAL", "ACESSO_NEGADO", "FINALIZADO"].includes(code)) return "Concluído";
  if (["CANCELADO", "ARQUIVADA"].includes(code)) return "Cancelado";
  if (["EM_ANALISE", "RECEBIDA", "RECEBIDO", "EM_TRIAGEM", "EM_TRAMITACAO", "ENCAMINHADO",
    "AGUARDANDO_UNIDADE", "AGUARDANDO_COMPLEMENTACAO", "RESPOSTA_EM_ELABORACAO", "RESPONDIDA",
    "RESPONDIDO", "RECURSO"].includes(code)) return "Em análise";
  return "Situação anterior";
}
