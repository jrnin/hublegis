export type CatalogKind = "sphere" | "processing" | "situation";
export type CatalogOption = {
  id: string;
  code: string;
  label: string;
  isActive: boolean;
  sortOrder: number;
};
export type ExerciseOption = { year: number; label: string | null; isActive: boolean };
export type AuthorOption = {
  id: string;
  displayName: string;
  isActive: boolean;
  councilorUserId: string | null;
  councilorUserIsActive: boolean | null;
};
export type RegisteredCouncilor = { id: string; name: string };
export type RegistrationReferences = {
  exercises: ExerciseOption[];
  authors: AuthorOption[];
  councilors: RegisteredCouncilor[];
  spheres: CatalogOption[];
  processingOrganizations: CatalogOption[];
  situations: CatalogOption[];
};
export type RegistrationInput = {
  exerciseYear: number;
  authors: Array<{
    councilorUserId: string;
    indicatedAmount: string;
    isPrimary: boolean;
  }>;
  hasCoauthorship: boolean;
  presentationDate: string;
  totalAmount: string;
  code: string;
  sphereId: string;
  processingOrganizationId: string;
  object: string;
  situationId: string;
  executionMethod: "external_transfer" | "direct_execution" | "";
  recipientName: string;
  recipientLegalNature: "public_entity" | "private_nonprofit" | "other" | "";
  recipientLegalNatureOther: string;
  recipientCnpj: string;
  transferAmount: string;
};
export type RegistrationAuthorRecord = {
  authorId: string;
  councilorUserId: string | null;
  displayName: string;
  indicatedAmountMinorUnits: string | null;
  isPrimary: boolean | null;
};
export type RegistrationRecord = {
  id: string;
  exerciseYear: number;
  authorId: string | null;
  authors: RegistrationAuthorRecord[];
  hasCoauthorship: boolean | null;
  presentationDate: string | null;
  totalAmountMinorUnits: string | null;
  code: string;
  sphereId: string;
  authorName: string | null;
  sphere: string;
  processingOrganizationId: string;
  processingOrganization: string;
  object: string;
  situationId: string;
  situation: string;
  executionMethod: RegistrationInput["executionMethod"] | null;
  recipientName: string | null;
  recipientLegalNature: RegistrationInput["recipientLegalNature"] | null;
  recipientLegalNatureOther: string | null;
  recipientCnpj: string | null;
  transferAmountMinorUnits: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
};
export type RegistrationDetail = {
  record: RegistrationRecord;
  history: Array<{ version: number; recordedAt: string; actorId: string; snapshot: Record<string, unknown> }>;
  documents: AmendmentDocument[];
};
export type AmendmentDocument = {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: string;
  uploadedBy: string;
  uploadedAt: string;
  downloadUrl: string;
};

export type PublicEmendasFilters = { exercises: number[]; authors: string[] };
export type PublicEmendaSummary = {
  id: string;
  exerciseYear: number;
  code: string;
  object: string;
  recipientName: string | null;
  authors: Array<{
    displayName: string;
    indicatedAmountMinorUnits: string | null;
    isPrimary: boolean | null;
  }>;
  totalAmountMinorUnits: string | null;
};
export type PublicEmendaDetail = PublicEmendaSummary & {
  presentationDate: string | null;
  sphere: string;
  processingOrganization: string;
  object: string;
  situation: string;
  hasCoauthorship: boolean | null;
  executionMethod: "external_transfer" | "direct_execution" | null;
  recipientName: string | null;
  recipientLegalNature: "public_entity" | "private_nonprofit" | "other" | null;
  recipientLegalNatureOther: string | null;
  recipientCnpj: string | null;
  transferAmountMinorUnits: string | null;
};

export function formatMinorUnits(value: string | null | undefined): string {
  if (value == null || !/^-?\d+$/.test(value)) return "—";
  const negative = value.startsWith("-");
  const absolute = (negative ? value.slice(1) : value).padStart(3, "0");
  const whole = absolute.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const fraction = absolute.slice(-2);
  return `${negative ? "-R$ " : "R$ "}${whole},${fraction}`;
}

export function minorUnitsToFormValue(value: string | null | undefined): string {
  if (value == null || !/^-?\d+$/.test(value)) return "";
  const negative = value.startsWith("-");
  const absolute = (negative ? value.slice(1) : value).padStart(3, "0");
  return `${negative ? "-" : ""}${absolute.slice(0, -2)},${absolute.slice(-2)}`;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const multipart = typeof FormData !== "undefined" && init?.body instanceof FormData;
  const response = await fetch(`/api/admin/emendas${path}`, {
    ...init,
    credentials: "same-origin",
    headers: {
      ...(init?.body && !multipart ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  if (response.status === 204) return undefined as T;
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(typeof payload?.message === "string" ? payload.message : "Não foi possível concluir a operação.");
  }
  return payload as T;
}

async function publicRequest<T>(path: string): Promise<T> {
  const response = await fetch(`/api/public/emendas${path}`, {
    credentials: "same-origin",
    headers: { Accept: "application/json" },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      typeof payload?.message === "string"
        ? payload.message
        : "Não foi possível carregar as emendas públicas.",
    );
  }
  return payload as T;
}

const body = (value: unknown) => JSON.stringify(value);

export const emendasPublicApi = {
  filters: () => publicRequest<PublicEmendasFilters>("/filters"),
  list: (filters: { exerciseYear?: number; author?: string; search?: string }) => {
    const params = new URLSearchParams();
    if (filters.exerciseYear !== undefined) params.set("exerciseYear", String(filters.exerciseYear));
    if (filters.author) params.set("author", filters.author);
    if (filters.search) params.set("search", filters.search);
    const query = params.toString();
    return publicRequest<PublicEmendaSummary[]>(query ? `?${query}` : "");
  },
  detail: (id: string) => publicRequest<PublicEmendaDetail>(`/${encodeURIComponent(id)}`),
};

export const emendasRegistrationApi = {
  references: () => request<RegistrationReferences>("/catalogs"),
  list: (search = "") => request<RegistrationRecord[]>(`/records?q=${encodeURIComponent(search)}`),
  detail: (id: string) => request<RegistrationDetail>(`/records/${encodeURIComponent(id)}`),
  uploadDocument: (id: string, file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<AmendmentDocument>(`/records/${encodeURIComponent(id)}/documents`, {
      method: "POST",
      body: form,
    });
  },
  create: (input: RegistrationInput) => request<RegistrationDetail>("/records", { method: "POST", body: body(input) }),
  update: (id: string, expectedVersion: number, input: RegistrationInput) =>
    request<RegistrationDetail>(`/records/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: body({ ...input, expectedVersion }),
    }),
  createOption: (kind: CatalogKind, input: { label: string; code?: string; sortOrder: number }) =>
    request<CatalogOption>(`/catalogs/${kind}`, {
      method: "POST",
      body: body({ label: input.label, code: input.code, sortOrder: input.sortOrder }),
    }),
  updateOption: (
    kind: CatalogKind,
    id: string,
    input: { label: string; code?: string; sortOrder: number; isActive: boolean },
  ) => request<CatalogOption>(`/catalogs/${kind}/${encodeURIComponent(id)}`, { method: "PUT", body: body(input) }),
  deactivateOption: (kind: CatalogKind, id: string) =>
    request<void>(`/catalogs/${kind}/${encodeURIComponent(id)}`, { method: "DELETE" }),
  createExercise: (year: number, label: string) =>
    request<ExerciseOption>("/exercises", { method: "POST", body: body({ year, label }) }),
  updateExercise: (year: number, input: { nextYear: number; label: string; isActive: boolean }) =>
    request<ExerciseOption>(`/exercises/${year}`, { method: "PUT", body: body({ year: input.nextYear, label: input.label, isActive: input.isActive }) }),
  deactivateExercise: (year: number) => request<void>(`/exercises/${year}`, { method: "DELETE" }),
  createAuthor: (displayName: string) => request<AuthorOption>("/authors", { method: "POST", body: body({ displayName }) }),
  linkCouncilor: (councilorUserId: string) =>
    request<AuthorOption>("/authors/link", { method: "POST", body: body({ councilorUserId }) }),
  updateAuthor: (id: string, input: { displayName: string; isActive: boolean }) =>
    request<AuthorOption>(`/authors/${encodeURIComponent(id)}`, { method: "PUT", body: body(input) }),
  deactivateAuthor: (id: string) => request<void>(`/authors/${encodeURIComponent(id)}`, { method: "DELETE" }),
};
