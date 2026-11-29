import { z } from "zod";

export const tenderModalities = ["Dispensa", "Dispensa Eletrônica", "Pregão Eletrônico", "Pregão Presencial", "Concorrência", "Concorrência Eletrônica", "Inexigibilidade", "Concurso", "Leilão", "Diálogo Competitivo"] as const;
export const tenderStatuses = ["Em andamento", "Suspensa", "Adjudicada", "Homologada", "Concluída", "Revogada", "Anulada", "Deserta", "Fracassada"] as const;
export const judgmentCriteria = ["Menor preço", "Maior desconto", "Melhor técnica ou conteúdo artístico", "Técnica e preço", "Maior lance", "Maior retorno econômico", "Não se aplica"] as const;
export const tenderSectors = ["Educação", "Saúde", "Administração"] as const;
export const attachmentTypes = ["Edital", "Extrato", "Homologação", "Adjudicação", "Contrato", "Aditivo", "Outros"] as const;
export const contractStatuses = ["Ativo", "Encerrado", "Rescindido"] as const;
export const awardStatuses: readonly string[] = ["Adjudicada", "Homologada", "Concluída"];
export const MAX_PROCUREMENT_FILE_BYTES = 20 * 1024 * 1024;

const text = (max: number) => z.string().trim().max(max);
const required = (max: number) => text(max).min(1, "Campo obrigatório.");
export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Informe uma data válida.").refine((value) => {
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}, "Informe uma data válida.");
const optionalDate = z.union([isoDate, z.literal("")]).default("");
export const money = z.string().trim().regex(/^\d{1,12}(\.\d{1,2})?$/, "Informe um valor positivo com até duas casas decimais.");
export const changeReason = required(1000).min(5, "Justifique a alteração com pelo menos 5 caracteres.");
export const recordId = z.string().uuid();
export const recordVersion = z.number().int().positive();

export const tenderFields = z.object({
  modality: z.enum(tenderModalities),
  number: required(60),
  year: z.number().int().min(1900).max(2200),
  administrativeProcess: required(100),
  description: required(20000),
  judgmentCriterion: z.enum(judgmentCriteria),
  estimatedValue: money,
  sectors: z.array(z.enum(tenderSectors)).min(1, "Selecione ao menos um setor.").max(3).transform((v) => Array.from(new Set(v))),
  budgetSheet: text(200).default(""),
  budgetAllocation: text(1000).default(""),
  publicationDate: isoDate,
  sessionDate: optionalDate,
  sessionTime: z.union([z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Horário inválido."), z.literal("")]).default(""),
  location: required(1000),
}).strict();
export const tenderInputSchema = tenderFields.superRefine((data, ctx) => {
  if (!!data.sessionDate !== !!data.sessionTime) ctx.addIssue({ code: "custom", path: [data.sessionDate ? "sessionTime" : "sessionDate"], message: "Informe a data e o horário juntos." });
  if (data.sessionDate && data.sessionDate < data.publicationDate) ctx.addIssue({ code: "custom", path: ["sessionDate"], message: "A realização não pode anteceder a publicação." });
});
export type TenderInput = z.infer<typeof tenderInputSchema>;
export type TenderStatus = typeof tenderStatuses[number];

export const supplierInputSchema = z.object({
  name: required(200),
  tradeName: text(200).default(""),
  documentType: z.enum(["CNPJ", "CPF"]),
  document: z.string().transform((v) => v.replace(/[^\d]/g, "")),
  email: z.union([z.string().trim().email().max(254), z.literal("")]).default(""),
  phone: text(30).default(""),
  address: text(1000).default(""),
  active: z.boolean().default(true),
}).strict().superRefine((data, ctx) => {
  if (data.document.length !== (data.documentType === "CNPJ" ? 14 : 11) || /^(\d)\1+$/.test(data.document))
    ctx.addIssue({ code: "custom", path: ["document"], message: `Informe um ${data.documentType} válido, com ${data.documentType === "CNPJ" ? 14 : 11} dígitos.` });
});
export type SupplierInput = z.infer<typeof supplierInputSchema>;

export const contractInputSchema = z.object({
  tenderId: recordId,
  supplierId: recordId,
  number: required(60),
  description: required(10000),
  value: money,
  signatureDate: isoDate,
  startDate: isoDate,
  endDate: isoDate,
  status: z.enum(contractStatuses).default("Ativo"),
  alertDays: z.number().int().min(1).max(180).default(30),
}).strict().superRefine((data, ctx) => {
  if (data.endDate < data.startDate) ctx.addIssue({ code: "custom", path: ["endDate"], message: "O término deve ser igual ou posterior ao início." });
  if (data.signatureDate > data.endDate) ctx.addIssue({ code: "custom", path: ["signatureDate"], message: "A assinatura não pode ser posterior ao término." });
});
export type ContractInput = z.infer<typeof contractInputSchema>;

export const amendmentInputSchema = z.object({
  number: required(60),
  signatureDate: isoDate,
  description: required(10000),
  type: z.enum(["Prazo", "Valor", "Prazo e valor"]),
  endDate: optionalDate,
  valueOperation: z.enum(["", "Acréscimo", "Supressão"]).default(""),
  valueChange: z.union([money, z.literal("")]).default(""),
  attachmentIds: z.array(recordId).min(1, "Vincule ao menos um documento do aditivo.").max(20),
}).strict().superRefine((v, ctx) => {
  const prazo = v.type !== "Valor", valor = v.type !== "Prazo";
  if (prazo !== !!v.endDate) ctx.addIssue({ code: "custom", path: ["endDate"], message: prazo ? "Informe o novo término." : "Este tipo não altera o prazo." });
  if (valor ? (!v.valueOperation || !v.valueChange || Number(v.valueChange) <= 0) : (!!v.valueOperation || !!v.valueChange))
    ctx.addIssue({ code: "custom", path: ["valueChange"], message: valor ? "Informe a operação e um valor maior que zero." : "Este tipo não altera o valor." });
  if (new Set(v.attachmentIds).size !== v.attachmentIds.length)
    ctx.addIssue({ code: "custom", path: ["attachmentIds"], message: "Não repita documentos." });
});
export type AmendmentInput = z.infer<typeof amendmentInputSchema>;
export type ContractAmendment = AmendmentInput & {
  id: string; contractId: string; tenderId: string; createdAt: string;
  before: { value: string; endDate: string }; after: { value: string; endDate: string };
};

export const contractNoticeSettingsSchema = z.object({
  enabled: z.boolean(),
  sender: z.union([z.string().trim().email().max(254), z.literal("")]),
  recipients: z.array(z.string().trim().email().max(254).transform(v => v.toLowerCase())).max(30)
    .transform(v => Array.from(new Set(v))),
}).strict().superRefine((v, ctx) => {
  if (v.enabled && (!v.sender || !v.recipients.length))
    ctx.addIssue({ code: "custom", message: "Para ativar, informe o remetente verificado e ao menos um destinatário." });
});
export const attachmentInputSchema = z.object({
  type: z.enum(attachmentTypes),
  documentDate: isoDate,
  description: text(2000).default(""),
  contractId: z.union([recordId, z.literal("")]).default(""),
}).strict();
export type AttachmentInput = z.infer<typeof attachmentInputSchema>;
export type Tender = TenderInput & { id: string; version: number; status: TenderStatus; winnerSupplierId: string | null; createdAt: string; updatedAt: string };
export type Supplier = SupplierInput & { id: string; version: number; createdAt: string; updatedAt: string };
export type PublicSupplier = Pick<Supplier, "id" | "name" | "tradeName" | "documentType" | "document">;
export type ContractValidity = "A iniciar" | "Vigente" | "A vencer" | "Vencido" | "Encerrado" | "Rescindido";
export type Contract = ContractInput & {
  id: string; version: number; createdAt: string; updatedAt: string; supplierName: string;
  tenderNumber: string; tenderYear: number; validity: ContractValidity; daysRemaining: number;
  original?: Pick<ContractInput, "value" | "endDate" | "startDate" | "signatureDate">;
};
export type ProcurementAttachment = AttachmentInput & {
  id: string; tenderId: string; version: number; fileName: string; mimeType: string; size: number;
  createdAt: string; withdrawnAt: string | null; withdrawalReason: string | null; url: string;
};
export type ProcurementEvent = {
  id: string; tenderId: string | null; supplierId: string | null; contractId: string | null;
  action: string; summary: string; reason: string; occurredAt: string;
  attachmentId?: string | null;
  actorName?: string; actorId?: string; before?: unknown; after?: unknown;
};
export type TenderDetail = { tender: Tender; attachments: ProcurementAttachment[]; timeline: ProcurementEvent[]; contracts: Contract[]; winner: PublicSupplier | null };
export type ProcurementList<T> = { items: T[]; total: number; page: number; pageSize: number };
export type ProcurementMetadata = {
  modalities: readonly string[]; statuses: readonly string[]; judgmentCriteria: readonly string[];
  sectors: readonly string[]; attachmentTypes: readonly string[]; contractStatuses: readonly string[];
  canManage: boolean; canAward: boolean;
};
export function saoPauloToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}
export function contractValidity(contract: Pick<ContractInput, "startDate" | "endDate" | "status" | "alertDays">, today = saoPauloToday()): { validity: ContractValidity; daysRemaining: number } {
  const daysRemaining = Math.round((Date.parse(`${contract.endDate}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000);
  const validity: ContractValidity = contract.status !== "Ativo" ? contract.status
    : today < contract.startDate ? "A iniciar"
    : daysRemaining < 0 ? "Vencido" : daysRemaining <= contract.alertDays ? "A vencer" : "Vigente";
  return { validity, daysRemaining };
}

export type ContractNoticeSettings = z.infer<typeof contractNoticeSettingsSchema>;

export type ContractNotice = {
  id: string; contractId: string; contractNumber: string; endDate: string; recipient: string;
  status: string; attempts: number; providerId: string | null; lastError: string | null;
  createdAt: string; updatedAt: string;
  attemptLog: { at: string; status: string; error?: string; providerId?: string }[];
};
