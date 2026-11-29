import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { ArrowRight, FileText, Gavel, MessageSquareText, RefreshCw, Users2 } from "lucide-react";
import { formatDateSafe } from "@/lib/dateUtils";
import { Badge } from "@/components/ui/badge";
import citizenImage from "./assets/ouvidoria-homem.webp";

type Activity = {
  id: number | string;
  activityNumber?: string | number;
  activityDate?: string;
  description?: string;
  exercicio?: string | number;
  authors?: { name: string }[];
  situacao?: string;
};

type ActivitiesByType = {
  indicacoes?: Activity[];
  projetosLei?: Activity[];
};

const ActivityPanel = ({
  title,
  label,
  activities,
  kind,
}: {
  title: string;
  label: string;
  activities: Activity[];
  kind: "indication" | "project";
}) => {
  const Icon = kind === "indication" ? FileText : Gavel;

  return (
    <section className="h-full min-w-0 rounded-[1.65rem] border border-[#e3e9e1] bg-[#fffefa] p-5 shadow-[0_14px_40px_-28px_rgba(22,55,35,0.28)] sm:p-6">
      <header className="mb-5 flex items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#e8f3eb] text-[#0B663C]">
          <Icon aria-hidden="true" className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[0.17em] text-[#758477]">{label}</p>
          <h2 className="mt-0.5 text-lg font-bold leading-tight text-[#183b29]">{title}</h2>
        </div>
      </header>

      {activities.length > 0 ? (
        <div className="space-y-3">
          {activities.slice(0, 2).map((activity) => {
            const authorCount = activity.authors?.length ?? 0;
            const author = authorCount
              ? `${activity.authors?.[0]?.name ?? ""}${authorCount > 1 ? ` +${authorCount - 1}` : ""}`
              : null;

            return (
              <Link
                key={activity.id}
                href={`/atividades/${activity.id}`}
                aria-label={`Ver ${kind === "indication" ? "indicação" : "projeto de lei"} ${activity.activityNumber ?? ""}: ${activity.description ?? "atividade legislativa"}`}
                className="group block rounded-2xl border border-[#e8ece5] bg-white p-4 transition duration-200 hover:-translate-y-0.5 hover:border-[#b7d3bf] hover:shadow-[0_10px_24px_-18px_rgba(11,102,60,0.5)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#16814b] focus-visible:ring-offset-2"
              >
                <div className="mb-3 flex items-start justify-between gap-2">
                  <Badge className="border border-[#d9e9dc] bg-[#eef6ef] px-2.5 text-[10px] font-semibold text-[#21643c] hover:bg-[#eef6ef]">
                    {kind === "indication" ? "Indicação" : "Projeto de Lei"}
                  </Badge>
                  <span className="shrink-0 text-[11px] font-medium tabular-nums text-[#7d887e]">
                    {activity.exercicio ?? ""}
                  </span>
                </div>
                <p className="line-clamp-2 min-h-[2.75rem] text-sm font-semibold leading-[1.35rem] text-[#263b2d]">
                  {activity.description || "Atividade legislativa"}
                </p>
                <p className="mt-2 text-xs text-[#647267]">
                  Nº {activity.activityNumber ?? "—"}
                  {activity.activityDate ? ` · ${formatDateSafe(activity.activityDate)}` : ""}
                </p>
                <div className="mt-4 flex min-h-5 items-center justify-between gap-2 border-t border-[#edf0eb] pt-3">
                  {author ? (
                    <span className="flex min-w-0 items-center gap-1.5 truncate text-[11px] text-[#6d796f]">
                      <Users2 aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-[#78917d]" />
                      <span className="truncate">{author}</span>
                    </span>
                  ) : <span />}
                  {activity.situacao ? (
                    <span className="max-w-[46%] truncate rounded-full bg-[#f5f3e9] px-2 py-1 text-[10px] font-medium text-[#776a43]">
                      {activity.situacao}
                    </span>
                  ) : null}
                </div>
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="flex min-h-[174px] flex-col items-center justify-center rounded-2xl border border-dashed border-[#dce5dc] bg-[#f7faf6] px-5 text-center">
          <span className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-[#e8f3eb] text-[#477553]">
            <Icon aria-hidden="true" className="h-4 w-4" />
          </span>
          <p className="text-sm font-semibold text-[#405848]">Nenhum registro recente</p>
          <p className="mt-1 text-xs leading-relaxed text-[#778379]">Novas publicações aparecerão aqui.</p>
        </div>
      )}
    </section>
  );
};

const PanelSkeleton = () => (
  <div aria-hidden="true" className="h-[390px] animate-pulse rounded-[1.65rem] border border-[#e3e9e1] bg-[#fffefa] p-6">
    <div className="mb-7 flex items-center gap-3">
      <div className="h-11 w-11 rounded-2xl bg-[#e8eee8]" />
      <div className="space-y-2"><div className="h-2.5 w-20 rounded bg-[#e8eee8]" /><div className="h-4 w-36 rounded bg-[#e8eee8]" /></div>
    </div>
    <div className="space-y-4">
      {[1, 2].map((item) => <div key={item} className="h-[132px] rounded-2xl bg-[#f0f3ee]" />)}
    </div>
  </div>
);

const LatestActivitiesByType = () => {
  const { data, isLoading, isError, refetch, isFetching } = useQuery<ActivitiesByType>({
    queryKey: ["/api/public/latest-activities-by-type"],
    queryFn: async () => {
      const response = await fetch("/api/public/latest-activities-by-type");
      if (!response.ok) throw new Error("Erro ao buscar atividades por tipo");
      return response.json();
    },
    refetchInterval: 30000,
    staleTime: 0,
    refetchOnWindowFocus: true,
    refetchIntervalInBackground: true,
  });

  if (isLoading) {
    return (
      <div className="grid min-w-0 grid-cols-1 gap-5 lg:grid-cols-[1fr_1.04fr_1fr] lg:gap-6" aria-label="Carregando atividades legislativas">
        <PanelSkeleton />
        <div className="min-h-[390px] animate-pulse rounded-[1.65rem] bg-[#e3eee5]" />
        <PanelSkeleton />
      </div>
    );
  }

  if (isError) {
    return (
      <div role="alert" className="flex flex-col items-center justify-center rounded-[1.65rem] border border-[#eadfd4] bg-[#fffaf5] px-6 py-10 text-center">
        <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-[#f5e8dc] text-[#9b6841]">
          <RefreshCw aria-hidden="true" className="h-5 w-5" />
        </span>
        <h2 className="text-lg font-bold text-[#3e4037]">Não foi possível carregar as atividades</h2>
        <p className="mt-1 max-w-md text-sm text-[#77776c]">Tente novamente em instantes para consultar as publicações legislativas.</p>
        <button
          type="button"
          onClick={() => refetch()}
          disabled={isFetching}
          className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-full bg-[#0B663C] px-5 text-sm font-semibold text-white transition hover:bg-[#084e2f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#16814b] focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-70"
        >
          <RefreshCw aria-hidden="true" className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
          {isFetching ? "Tentando novamente" : "Tentar novamente"}
        </button>
      </div>
    );
  }

  return (
    <div className="grid min-w-0 grid-cols-1 items-stretch gap-5 lg:grid-cols-[1fr_1.04fr_1fr] lg:gap-6">
      <ActivityPanel title="Últimas Indicações" label="Acompanhe" activities={data?.indicacoes ?? []} kind="indication" />

      <section className="relative isolate flex min-h-[390px] min-w-0 flex-col overflow-hidden rounded-[1.65rem] bg-[#0B663C] shadow-[0_20px_50px_-30px_rgba(11,73,42,0.7)] sm:min-h-[440px]">
        <img
          src={citizenImage}
          alt="Homem de aproximadamente 40 anos com sorriso discreto em ambiente externo"
          className="absolute inset-0 -z-20 h-full w-full object-cover object-[64%_center]"
          loading="lazy"
        />
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-t from-[#063f27]/95 via-[#0B663C]/65 to-[#125c3d]/15" />
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-r from-[#0B663C]/65 via-transparent to-transparent" />
        <div className="flex flex-1 flex-col justify-end p-6 text-white sm:p-8">
          <div className="mb-auto pt-1">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/35 bg-[#0b5738]/45 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-white backdrop-blur-sm">
              <MessageSquareText aria-hidden="true" className="h-3.5 w-3.5" />
              Sua voz transforma
            </span>
          </div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#e6c98a]">Ouvidoria da Câmara</p>
          <h2 className="max-w-[17rem] text-[2rem] font-bold leading-[1.05] tracking-[-0.035em] text-white sm:text-[2.35rem]">
            Urânia escuta você.
          </h2>
          <p className="mt-3 max-w-sm text-sm leading-relaxed text-white/90">
            Envie sugestões, registre solicitações e acompanhe sua manifestação. A participação cidadã começa com uma conversa.
          </p>
          <Link
            href="/ouvidoria"
            className="mt-6 inline-flex min-h-12 w-fit items-center justify-center gap-2 rounded-full bg-[#fffaf0] px-5 text-sm font-bold text-[#155c38] shadow-sm transition hover:-translate-y-0.5 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B663C]"
          >
            Acessar a Ouvidoria
            <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </Link>
        </div>
      </section>

      <ActivityPanel title="Últimos Projetos de Lei" label="Em pauta" activities={data?.projetosLei ?? []} kind="project" />
    </div>
  );
};

export default LatestActivitiesByType;
