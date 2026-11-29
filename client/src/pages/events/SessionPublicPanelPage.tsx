import type { ComponentProps } from "react";
import { useQuery } from "@tanstack/react-query";
import SessionPublicDisplay from "./SessionPublicDisplay";

type PublicPanelResponse = {
  session: ComponentProps<typeof SessionPublicDisplay>["session"];
  serverTime: string;
};

async function loadPublicSessionPanel(eventId: number | null): Promise<PublicPanelResponse> {
  const response = await fetch(`/api/public/session-panel${eventId ? `?eventId=${eventId}` : ""}`, {
    credentials: "omit",
    cache: "no-store",
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data?.message || "Não foi possível consultar o estado público da sessão.");
  }
  return data as PublicPanelResponse;
}

export default function SessionPublicPanelPage() {
  const requestedId = Number(new URLSearchParams(window.location.search).get("eventId"));
  const eventId = Number.isSafeInteger(requestedId) && requestedId > 0 ? requestedId : null;
  const query = useQuery({
    queryKey: ["public-session-panel", eventId],
    queryFn: () => loadPublicSessionPanel(eventId),
    refetchInterval: 2500,
    refetchOnWindowFocus: true,
    retry: true,
  });

  return (
    <SessionPublicDisplay
      session={query.data?.session ?? null}
      serverTime={query.data?.serverTime ?? new Date().toISOString()}
      isLoading={query.isLoading}
      error={query.error instanceof Error ? query.error.message : null}
    />
  );
}
