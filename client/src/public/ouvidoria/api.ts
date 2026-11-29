import type { PublicConfig, PublicSubject, PublicSubmissionInput, PublicReceipt, PublicLookup, StagedPublicAttachment } from "@shared/ouvidoriaPublic";

export class PublicApiError extends Error {
  constructor(public code: string, message: string, public status: number) { super(message); }
}
async function request<T>(url: string, body?: unknown, method = body === undefined ? "GET" : "POST"): Promise<T> {
  const response = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
    credentials: "omit",
  });
  const data = await response.json();
  if (!response.ok) throw new PublicApiError(
    data.error?.code ?? "UNAVAILABLE",
    data.error?.message ?? "Não foi possível concluir a solicitação.", response.status,
  );
  return data as T;
}
export const loadPublicConfig = () => request<PublicConfig>("/api/public/ouvidoria/config");
export const loadUnitSubjects = (unitId: string) =>
  request<PublicSubject[]>(`/api/public/ouvidoria/units/${encodeURIComponent(unitId)}/subjects`);
export const submitManifestation = (data: PublicSubmissionInput) =>
  request<PublicReceipt>("/api/public/manifestations", data);
export async function uploadPublicAttachments(files: File[]): Promise<StagedPublicAttachment[]> {
  const body = new FormData();
  files.forEach((file) => body.append("files", file));
  const response = await fetch("/api/public/manifestations/attachments", {
    method: "POST", body, cache: "no-store", credentials: "omit",
  });
  const data = await response.json();
  if (!response.ok) throw new PublicApiError(data.error?.code ?? "UNAVAILABLE",
    data.error?.message ?? "Não foi possível enviar os anexos.", response.status);
  return data.attachments as StagedPublicAttachment[];
}
export const deletePublicAttachment = (attachment: Pick<StagedPublicAttachment, "id" | "token">) =>
  request<{ deleted: boolean }>(`/api/public/manifestations/attachments/${encodeURIComponent(attachment.id)}`, { token: attachment.token }, "DELETE");
export const lookupManifestation = (protocol: string) =>
  request<PublicLookup>("/api/public/manifestations/lookup", { protocol });