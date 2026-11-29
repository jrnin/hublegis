import { z } from "zod";
import type { User } from "./schema";

const optional = (schema: z.ZodString) => schema.or(z.literal("")).optional();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data de nascimento inválida").refine(value => {
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}, "Data de nascimento inválida");
const profile = z.object({
  name: z.string().trim().min(3, "Nome deve ter no mínimo 3 caracteres"),
  role: z.enum(["admin", "restricted", "councilor", "executive"], { message: "Selecione um perfil válido" }),
  email: optional(z.string().trim().email("Email inválido")),
  cpf: optional(z.string().trim().regex(/^\d{3}\.\d{3}\.\d{3}-\d{2}$/, "CPF inválido. Use o formato 000.000.000-00")),
  birthDate: date.or(z.literal("")).optional(),
  zipCode: optional(z.string().trim().regex(/^\d{5}-\d{3}$/, "CEP inválido. Use o formato 00000-000")),
  address: optional(z.string().trim().min(3, "Endereço deve ter no mínimo 3 caracteres")),
  neighborhood: z.string().trim().optional(),
  number: z.string().trim().optional(),
  city: optional(z.string().trim().min(2, "Cidade deve ter no mínimo 2 caracteres")),
  state: optional(z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, "Estado deve ter 2 letras")),
  legislatureId: z.preprocess(
    value => value === "" || value === null ? null : typeof value === "string" ? Number(value) : value,
    z.number().int().positive().nullable().optional(),
  ),
  maritalStatus: z.string().trim().optional(),
  occupation: z.string().trim().optional(),
  education: z.string().trim().optional(),
  partido: z.string().trim().optional(),
});
const password = z.string().min(6, "Senha deve ter no mínimo 6 caracteres");
const matches = (value: { password?: string; confirmPassword?: string }) =>
  !value.confirmPassword || value.password === value.confirmPassword;
const confirmation = { message: "As senhas não conferem", path: ["confirmPassword"] };

export const adminUserCreateSchema = profile.extend({
  password,
  confirmPassword: z.string().optional(),
}).refine(matches, confirmation);
export const adminUserUpdateSchema = profile.partial().extend({
  password: password.or(z.literal("")).optional(),
  confirmPassword: z.string().optional(),
}).refine(matches, confirmation);
export type AdminUserInput = z.infer<typeof adminUserCreateSchema>;

/** Blank optional fields are SQL NULL, never shared empty unique identifiers. */
export function normalizeAdminUserData(input: Partial<AdminUserInput>): Partial<User> {
  const { password: _password, confirmPassword: _confirmation, birthDate, ...fields } = input;
  const result: Record<string, unknown> = { ...fields };
  for (const key of ["email", "cpf", "zipCode", "address", "neighborhood", "number", "city", "state", "maritalStatus", "occupation", "education", "partido"]) {
    if (key in result && !result[key]) result[key] = null;
  }
  if ("birthDate" in input)
    result.birthDate = birthDate ? new Date(`${birthDate}T00:00:00Z`) : null;
  return result as Partial<User>;
}
