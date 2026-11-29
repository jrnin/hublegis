import { z } from "zod";
import type { PublicSubmission } from "@shared/ouvidoriaPublic";

const safeText = (min: number, max: number) =>
  z.string().trim().min(min).max(max).refine((text) => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(text));
const email = z.string().trim().toLowerCase().max(254).email();
export const publicSubmissionSchema = z.object({
  domain: z.enum(["OUVIDORIA", "ESIC"]),
  typeId: z.string().uuid(),
  unitId: z.string().uuid(),
  subjectId: z.string().uuid(),
  categoryId: z.string().uuid().nullable(),
  identificationMode: z.enum(["IDENTIFIED", "ANONYMOUS"]),
  identity: z.object({
    name: safeText(2, 160),
    email,
    emailConfirmation: email,
    phone: z.string().trim().max(30).regex(/^[0-9+()\s.-]*$/).optional(),
  }).strict().optional(),
  privacyAcknowledged: z.literal(true),
  description: safeText(20, 10000),
  priorityEligibility: z.object({
    age60Plus: z.boolean(),
    hasDisability: z.boolean(),
    dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
      const parsed = new Date(`${value}T00:00:00.000Z`);
      return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
    }).optional(),
  }).strict(),
  attachments: z.array(z.object({
    id: z.string().uuid(),
    token: z.string().min(40).max(64).regex(/^[A-Za-z0-9_-]+$/),
    name: safeText(1, 180),
    mimeType: z.enum(["application/pdf", "image/jpeg", "image/png"]),
    byteLength: z.number().int().min(1).max(5 * 1024 * 1024),
  }).strict()).max(5).optional(),
  website: z.string().max(0).optional(),
}).strict().superRefine((data, ctx) => {
  if (data.identificationMode === "ANONYMOUS") {
    if (data.domain === "ESIC" || data.identity !== undefined)
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["identificationMode"], message: "Identificação inválida." });
  } else if (!data.identity || data.identity.email !== data.identity.emailConfirmation) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["identity"], message: "Informe nome e e-mails iguais e válidos." });
  }
  const eligibility = data.priorityEligibility;
  if (eligibility.age60Plus && !eligibility.dateOfBirth)
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["priorityEligibility", "dateOfBirth"], message: "Informe sua data de nascimento." });
  if (!eligibility.age60Plus && eligibility.dateOfBirth)
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["priorityEligibility", "dateOfBirth"], message: "A data de nascimento só é aceita quando a pessoa declara ter 60 anos ou mais." });
  if (eligibility.age60Plus && eligibility.dateOfBirth && !isAtLeast60(eligibility.dateOfBirth))
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["priorityEligibility", "dateOfBirth"], message: "A data informada não confirma 60 anos ou mais." });
  if (eligibility.age60Plus && data.identificationMode === "ANONYMOUS")
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["priorityEligibility", "age60Plus"], message: "A data de nascimento pode identificar você; o pedido por idade exige um registro identificado." });
  if (data.attachments?.length && data.domain !== "OUVIDORIA")
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["attachments"], message: "Anexos não estão disponíveis para este serviço." });
  if (data.attachments && data.attachments.reduce((total, file) => total + file.byteLength, 0) > 10 * 1024 * 1024)
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["attachments"], message: "O tamanho total dos anexos excede o limite." });
}).transform(({ priorityEligibility, ...data }): PublicSubmission => {
  const grounds = [
    priorityEligibility.age60Plus
      ? `Pessoa com 60 anos ou mais; data de nascimento informada: ${priorityEligibility.dateOfBirth!.split("-").reverse().join("/")}.`
      : "",
    priorityEligibility.hasDisability ? "Pessoa com deficiência." : "",
  ].filter(Boolean);
  return {
    ...data,
    priorityRequested: grounds.length > 0,
    ...(grounds.length ? { priorityReason: grounds.join(" ") } : {}),
  };
});

function saoPauloDate(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(now);
  const part = (name: string) => parts.find((item) => item.type === name)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function isAtLeast60(birthDate: string, now = new Date()): boolean {
  const [birthYear, birthMonth, birthDay] = birthDate.split("-").map(Number);
  const [year, month, day] = saoPauloDate(now).split("-").map(Number);
  const age = year - birthYear;
  return age > 60 || (age === 60 && (month > birthMonth || (month === birthMonth && day >= birthDay)));
}

export function parseSubmission(input: unknown): PublicSubmission {
  return publicSubmissionSchema.parse(input) as PublicSubmission;
}
export const publicLookupSchema = z.object({
  protocol: z.string().trim().toUpperCase().min(14).max(40).regex(/^[A-Z0-9]{2,8}-[0-9]{4}-[A-Z2-9]{6,12}$/),
}).strict();

export function persistedDeadlineDisplay(dueAt: string, now = new Date()) {
  const day = (date: Date) => {
    const parts = new Intl.DateTimeFormat("en", {
      timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
    }).formatToParts(date);
    const value = (type: string) => Number(parts.find((part) => part.type === type)?.value);
    return Date.UTC(value("year"), value("month") - 1, value("day"));
  };
  const remainingDays = Math.round((day(new Date(dueAt)) - day(now)) / 86400000);
  return { remainingDays, text: remainingDays === 0 ? "Vence hoje" : remainingDays < 0
    ? `Vencido há ${Math.abs(remainingDays)} dia${remainingDays === -1 ? "" : "s"}`
    : `${remainingDays} dia${remainingDays === 1 ? "" : "s"} restante${remainingDays === 1 ? "" : "s"}` };
}