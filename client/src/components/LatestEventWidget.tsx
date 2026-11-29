import { useQuery } from '@tanstack/react-query';
import { Link } from 'wouter';
import { ArrowRight, CalendarDays } from 'lucide-react';

interface LatestEvent {
  title: string;
  date: string;
}

interface LatestEventWidgetProps {
  className?: string;
}

export function LatestEventWidget({ className }: LatestEventWidgetProps) {
  const { data: latestEvent, isLoading, isError } = useQuery<LatestEvent | null>({
    queryKey: ['/api/public/events/latest'],
    refetchInterval: 30 * 1000, // Atualizar a cada 30 segundos
    staleTime: 15 * 1000, // Considerar stale após 15 segundos
  });

  return (
    <Link
      href="/sessoes"
      aria-label={latestEvent ? `Próxima Sessão: ${latestEvent.title}, ${latestEvent.date}` : 'Consultar sessões públicas'}
      className={`group flex min-w-0 items-center gap-2 rounded-xl border border-[#dfe8df] bg-white/95 px-2.5 py-1.5 shadow-sm transition hover:border-[#0B663C]/40 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B663C] dark:border-slate-700 dark:bg-slate-800 ${className ?? ''}`}
    >
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#e9f2eb] text-[#0B663C] dark:bg-green-900/50 dark:text-green-300">
        <CalendarDays size={16} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[8px] font-bold uppercase tracking-[.1em] text-[#64786a] dark:text-slate-300">
          Próxima Sessão
        </span>
        {isLoading ? (
          <span className="block truncate text-[11px] font-semibold text-slate-700 dark:text-slate-100">Carregando evento…</span>
        ) : isError ? (
          <span className="block truncate text-[11px] font-semibold text-slate-700 dark:text-slate-100">Consulte as sessões</span>
        ) : latestEvent ? (
          <>
            <span className="block truncate text-[11px] font-semibold text-[#203e32] group-hover:text-[#0B663C] dark:text-white">
              {latestEvent.title}
            </span>
            <span className="block text-[9px] text-[#728072] dark:text-slate-300">{latestEvent.date}</span>
          </>
        ) : (
          <span className="block truncate text-[11px] font-semibold text-slate-700 dark:text-slate-100">Nenhum evento cadastrado</span>
        )}
      </span>
      <ArrowRight size={13} className="shrink-0 text-[#8a9b8c] transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
    </Link>
  );
}