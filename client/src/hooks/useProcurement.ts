import { useQuery } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";

export async function procurementRequest<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const multipart = body instanceof FormData;
  const res = await fetch(path, {
    method, credentials: "include",
    headers: body !== undefined && !multipart ? { "Content-Type": "application/json" } : undefined,
    body: body === undefined ? undefined : multipart ? body : JSON.stringify(body),
  });
  if (!res.ok) {
    const payload = await res.json().catch(() => ({}));
    throw new Error(payload.message || "Não foi possível concluir a operação.");
  }
  return res.json();
}
export function useProcurementData<T>(path: string, enabled = true) {
  return useQuery<T>({
    queryKey: [path], queryFn: () => procurementRequest<T>(path), enabled,
    // Recompute date-based validity while a contract screen remains open.
    refetchInterval: /\/contracts|\/tenders\/[0-9a-f-]{36}/i.test(path) ? 60_000 : false,
  });
}
export async function invalidateProcurement() {
  await queryClient.invalidateQueries({ predicate: (query) => String(query.queryKey[0]).includes("/procurement") });
}
