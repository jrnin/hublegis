import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Check, FileText, Trash2 } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Link } from "wouter";
import { apiRequest } from "@/lib/queryClient";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";

interface AgendaNotice {
  id: string;
  type: "session_agenda_published";
  message: string;
  timestamp: string;
  read: boolean;
  link: string;
  agenda: { eventId: number; eventTitle: string; eventDate: string };
}

const queryKey = ["/api/session-agenda-notifications"] as const;

function formatEventDate(value: string) {
  const date = new Date(`${value.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", dateStyle: "short" }).format(date);
}

export default function SessionAgendaNotificationBell() {
  const client = useQueryClient();
  const notices = useQuery<AgendaNotice[]>({
    queryKey,
    queryFn: () => apiRequest<AgendaNotice[]>("/api/session-agenda-notifications"),
    refetchInterval: 30_000,
    retry: false,
  });
  const mutation = useMutation({
    mutationFn: async (action: { method: "POST" | "DELETE"; path: string }) => {
      await apiRequest(action.method, action.path);
    },
    onSuccess: () => client.invalidateQueries({ queryKey }),
  });
  const unread = notices.data?.filter((notice) => !notice.read).length ?? 0;

  function formatTimestamp(value: string) {
    try {
      return formatDistanceToNow(new Date(value), { addSuffix: true, locale: ptBR });
    } catch {
      return "agora";
    }
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative shrink-0" aria-label={`Notificações de pautas${unread ? `, ${unread} não lidas` : ""}`}>
          <Bell className="h-5 w-5" aria-hidden="true" />
          {unread > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-700 px-1 text-[10px] font-semibold text-white">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(22rem,calc(100vw-1rem))] p-0">
        <header className="flex items-center justify-between gap-3 border-b p-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Avisos de pautas</h2>
            <p className="mt-0.5 text-xs text-slate-500">{unread} não lidas</p>
          </div>
          {unread > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="h-8 gap-1.5 px-2 text-xs"
              disabled={mutation.isPending}
              onClick={() => mutation.mutate({ method: "POST", path: "/api/session-agenda-notifications/read-all" })}
            >
              <Check className="h-3.5 w-3.5" /> Marcar lidas
            </Button>
          )}
        </header>
        {notices.isLoading ? (
          <div className="p-8 text-center text-sm text-slate-500" role="status">Carregando avisos…</div>
        ) : notices.isError ? (
          <div className="p-5 text-sm text-amber-800" role="status">
            Não foi possível carregar os avisos.
            <Button variant="link" size="sm" className="ml-1 h-auto p-0" onClick={() => void notices.refetch()}>Tentar novamente</Button>
          </div>
        ) : !notices.data?.length ? (
          <div className="px-5 py-10 text-center">
            <Bell className="mx-auto mb-2 h-8 w-8 text-slate-300" aria-hidden="true" />
            <p className="text-sm text-slate-600">Nenhum aviso de pauta</p>
            <p className="mt-1 text-xs text-slate-500">As pautas publicadas aparecerão aqui.</p>
          </div>
        ) : (
          <>
            <ScrollArea className="max-h-[min(24rem,65vh)]">
              <div className="divide-y">
                {notices.data.map((notice) => (
                  <article key={notice.id} className={`flex gap-2 p-3 ${notice.read ? "" : "bg-emerald-50/60"}`}>
                    <Link
                      href={notice.link}
                      onClick={() => {
                        if (!notice.read) mutation.mutate({ method: "POST", path: `/api/session-agenda-notifications/${encodeURIComponent(notice.id)}/read` });
                      }}
                      className="min-w-0 flex-1 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
                    >
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="gap-1 border-emerald-200 bg-white text-emerald-800">
                          <FileText className="h-3 w-3" /> Atualização da pauta
                        </Badge>
                        {!notice.read && <span className="h-1.5 w-1.5 rounded-full bg-emerald-700" aria-label="Não lida" />}
                      </div>
                      <p className="mt-2 text-sm font-medium leading-5 text-slate-800">{notice.message}</p>
                      <p className="mt-1 text-xs text-slate-600">{notice.agenda.eventTitle} · {formatEventDate(notice.agenda.eventDate)}</p>
                      <p className="mt-1 text-[11px] text-slate-500">{formatTimestamp(notice.timestamp)} · Abrir pauta da sessão</p>
                    </Link>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 shrink-0 text-slate-500"
                      aria-label={`Excluir aviso de ${notice.agenda.eventTitle}`}
                      disabled={mutation.isPending}
                      onClick={() => mutation.mutate({ method: "DELETE", path: `/api/session-agenda-notifications/${encodeURIComponent(notice.id)}` })}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </article>
                ))}
              </div>
            </ScrollArea>
            <footer className="flex justify-end border-t p-2">
              <Button
                variant="ghost"
                size="sm"
                className="h-8 text-xs text-slate-600"
                disabled={mutation.isPending}
                onClick={() => mutation.mutate({ method: "DELETE", path: "/api/session-agenda-notifications" })}
              >
                Limpar avisos
              </Button>
            </footer>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}
