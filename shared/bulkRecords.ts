import { z } from "zod";
import { MAX_BULK_LEGISLATIVE_TOTAL_BYTES, MAX_LEGISLATIVE_FILE_BYTES } from "./legislativeFileLimits";

export const bulkLimits = {
  files: 20,
  fileBytes: MAX_LEGISLATIVE_FILE_BYTES,
  totalBytes: MAX_BULK_LEGISLATIVE_TOTAL_BYTES,
};
export type BulkModule = "activity" | "document";
const optionalId = z.number().int().positive().max(2147483647).optional();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Informe a data")
  .refine((value) => {
    const parsed = new Date(`${value}T12:00:00Z`);
    return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  }, "Data inválida");
const common = z.object({
  number: z.number().int().positive("Informe um número positivo").max(2147483647).optional(),
  date, type: z.string().trim().min(1, "Selecione o tipo"),
  description: z.string().trim().min(3, "Descrição obrigatória (mínimo de 3 caracteres)").max(20000),
  status: z.string().trim().min(1, "Selecione a situação"),
  exercicio: z.string().trim().min(1, "Selecione o exercício"),
  eventId: optionalId,
});
export const bulkDocumentSchema = common.extend({
  category: z.string().trim().optional(),
  authorType: z.enum(["Legislativo", "Executivo"], { required_error: "Selecione a autoria" }),
  activityId: optionalId, parentDocumentId: optionalId,
}).strict();
export const bulkActivitySchema = common.extend({
  number: z.number().int().positive("Informe o número da atividade").max(2147483647),
  authorIds: z.array(z.string().min(1)).min(1, "Selecione pelo menos um autor").max(100)
    .refine((ids) => new Set(ids).size === ids.length, "Autores repetidos"),
  regimeTramitacao: z.enum(["Ordinária", "Urgente"]),
  approvalType: z.enum(["", "councilors", "committees"]).default(""),
}).strict();
export type BulkRecord = z.infer<typeof bulkDocumentSchema> | z.infer<typeof bulkActivitySchema>;
export type BulkSuggestions = {
  suggestions: { type?: string; date?: string; number?: number; exercicio?: string };
  method: "text" | "ocr" | "filename" | "none";
  warnings: string[];
  excerpt: string;
};
