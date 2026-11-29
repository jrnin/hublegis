import { useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import * as Dialog from "@radix-ui/react-dialog";
import { Link } from "wouter";
import { ArrowRight, CalendarDays, ChevronDown, FileText, Landmark, Loader2, X } from "lucide-react";
import { activityLabels, groupCouncilors, hasAttendance, publicPortraitUrl, type CouncilorMetrics, type DisplayCouncilor, type PublicBoard } from "./councilorSectionData";
import "./CouncilorSection.css";

async function fetchPublicList<T>(url: string): Promise<T[]> {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Não foi possível carregar os dados.");
  const data = await response.json();
  if (!Array.isArray(data)) throw new Error("Resposta inválida do servidor.");
  return data;
}

function Portrait({ councilor, className = "" }: { councilor: DisplayCouncilor; className?: string }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const url = publicPortraitUrl(councilor.profileImageUrl);
  return url && failedUrl !== url ? (
    <img className={`mesa-portrait ${className}`} src={url} alt={councilor.name} onError={() => setFailedUrl(url)} />
  ) : (
    <span className={`mesa-portrait mesa-initials ${className}`} aria-label={`Foto não disponível: ${councilor.name}`}>
      {councilor.name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase()}
    </span>
  );
}

function CouncilorCard({ councilor, featured = false, onSelect }: {
  councilor: DisplayCouncilor;
  featured?: boolean;
  onSelect: (councilor: DisplayCouncilor, element: HTMLButtonElement) => void;
}) {
  return (
    <button type="button" className={`mesa-person-card${featured ? " mesa-person-card--featured" : ""}`}
      onClick={event => onSelect(councilor, event.currentTarget)}
      aria-label={`Ver detalhes de ${councilor.name}, ${councilor.office}`} data-testid={`mesa-card-${councilor.id}`}>
      <span className="mesa-card-photo-wrap">
        <Portrait councilor={councilor} />
        {featured && <span className="mesa-office-pill">{councilor.office}</span>}
      </span>
      <span className="mesa-card-name">{councilor.name}</span>
      {!featured && <span className="mesa-card-office">{councilor.office}</span>}
      <span className="mesa-card-stats">
        <span><span className="mesa-stat-label">Presença</span><strong>{hasAttendance(councilor) ? `${councilor.presence!.percentage}%` : "—"}</strong></span>
        <span className="mesa-card-activity"><span className="mesa-stat-label">Atividades</span><strong>{councilor.metricsAvailable === false ? "—" : councilor.activities?.total ?? "—"}</strong></span>
      </span>
      <span className="mesa-card-hint">Ver perfil <ArrowRight size={13} aria-hidden="true" /></span>
    </button>
  );
}

export default function CouncilorSection() {
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(currentYear);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const returnFocus = useRef<HTMLButtonElement | null>(null);
  const years = Array.from({ length: 5 }, (_, index) => currentYear - index);
  const metrics = useQuery<CouncilorMetrics[]>({
    queryKey: ["/api/public/councilors-metrics", year],
    queryFn: () => fetchPublicList<CouncilorMetrics>(`/api/public/councilors-metrics?year=${year}`),
    refetchInterval: 30000,
  });
  const boards = useQuery<PublicBoard[]>({
    queryKey: ["/api/public/boards"],
    queryFn: () => fetchPublicList<PublicBoard>("/api/public/boards"),
    refetchInterval: 30000,
  });
  const { board, members, others } = useMemo(() => groupCouncilors(metrics.data || [], boards.data || [], year), [metrics.data, boards.data, year]);
  const selected = [...members, ...others].find(person => person.id === selectedId);
  const isLoading = metrics.isLoading || boards.isLoading;
  const activityEntries = selected ? Object.entries(activityLabels).map(([key, label]) => [label, selected.activities?.[key] ?? 0] as const) : [];
  const facts = selected ? [
    ["Nome completo", selected.name],
    ["Naturalidade", selected.city && selected.state ? `${selected.city}/${selected.state}` : null],
    ["Estado civil", selected.maritalStatus],
    ["Grau de instrução", selected.education],
    ["Ocupação", selected.occupation],
  ].filter(([, value]) => !!value) : [];

  return (
    <Dialog.Root open={!!selected} onOpenChange={open => { if (!open) setSelectedId(null); }}>
      <section className="mesa-section" id="vereadores" aria-labelledby="mesa-heading">
        <div className="mesa-shell">
          <header className="mesa-heading">
            <div className="mesa-heading-copy">
              <p className="mesa-eyebrow">Representação legislativa</p>
              <h2 id="mesa-heading">Vereadores</h2>
              <p className="mesa-intro">Conheça quem representa Urânia e acompanhe o trabalho da Câmara.</p>
            </div>
            <label className="mesa-year-select"><CalendarDays size={15} aria-hidden="true" /><span>Exercício</span>
              <span className="mesa-select-control">
                <select value={year} onChange={event => { setYear(Number(event.target.value)); setSelectedId(null); }} aria-label="Selecionar exercício">
                  {years.map(option => <option key={option} value={option}>{option}</option>)}
                </select><ChevronDown size={14} aria-hidden="true" />
              </span>
            </label>
          </header>
          {isLoading ? <div className="mesa-status" role="status"><Loader2 className="animate-spin" /> Carregando vereadores e Mesa Diretora…</div>
            : metrics.isError ? <div className="mesa-status" role="alert">Não foi possível carregar os vereadores. <button onClick={() => metrics.refetch()}>Tentar novamente</button></div>
            : <>
              <div className="mesa-section-heading">
                <span className="mesa-heading-rule" /><h3><span className="mesa-heading-icon"><Landmark size={16} /></span>Mesa Diretora</h3>
                <span className="mesa-heading-note">Exercício {year}</span><span className="mesa-heading-rule mesa-heading-rule--end" />
              </div>
              {boards.isError ? <div className="mesa-status" role="alert">Não foi possível carregar a Mesa Diretora. <button onClick={() => boards.refetch()}>Tentar novamente</button></div>
                : members.length ? <div className="mesa-board-grid">{members.map(person => <CouncilorCard key={person.id} councilor={person} featured onSelect={(person, element) => { returnFocus.current = element; setSelectedId(person.id); }} />)}</div>
                : <p className="mesa-status">{board ? "A Mesa Diretora deste exercício ainda não possui membros cadastrados." : "Nenhuma Mesa Diretora cadastrada para este exercício."}</p>}
              <div className="mesa-other-header"><div><p className="mesa-eyebrow">Representação plural</p><h3>{members.length ? "Demais vereadores" : "Vereadores"}</h3></div><span className="mesa-count">{others.length} {others.length === 1 ? "parlamentar" : "parlamentares"}</span></div>
              {others.length ? <div className="mesa-other-grid">{others.map(person => <CouncilorCard key={person.id} councilor={person} onSelect={(person, element) => { returnFocus.current = element; setSelectedId(person.id); }} />)}</div>
                : <p className="mesa-status">{members.length ? "Todos os vereadores cadastrados integram a Mesa Diretora." : "Nenhum vereador cadastrado no momento."}</p>}
            </>}
        </div>
      </section>
      {selected && <Dialog.Portal>
        <Dialog.Overlay className="mesa-overlay" />
        <Dialog.Content className="mesa-drawer" onCloseAutoFocus={event => { event.preventDefault(); returnFocus.current?.focus(); }}>
          <div className="mesa-drawer-top"><span className="mesa-drawer-kicker"><Landmark size={14} /> Perfil parlamentar</span>
            <Dialog.Close className="mesa-close-button" aria-label="Fechar detalhes"><X size={19} /></Dialog.Close>
          </div>
          <div className="mesa-drawer-scroll">
            <div className="mesa-drawer-identity"><Portrait councilor={selected} className="mesa-drawer-portrait" /><div>
              <span className="mesa-drawer-role">{selected.office}</span>
              <Dialog.Title asChild><h2>{selected.name}</h2></Dialog.Title>
              <Dialog.Description className="mesa-drawer-party">{selected.partido || "Parlamentar"}{selected.legislature && ` · ${selected.legislature}`}</Dialog.Description>
            </div></div>
            <div className="mesa-drawer-section-title"><div><span className="mesa-eyebrow">Resumo do exercício</span><h3>Atuação em {year}</h3></div></div>
            {selected.metricsAvailable === false ? <p className="mesa-status" role="status">Métricas não disponíveis para este parlamentar.</p> : <>
              <div className="mesa-attendance-panel">
                <div className="mesa-attendance-primary"><span className="mesa-stat-label">Presença nas sessões</span><strong>{hasAttendance(selected) ? <>{selected.presence!.percentage}<small>%</small></> : "—"}</strong></div>
                <div className="mesa-attendance-divider" />
                <div className="mesa-attendance-counts">{hasAttendance(selected) ? <>
                  <span><i className="mesa-presence-dot" /> Presente <strong>{selected.presence!.presente}</strong></span>
                  <span><i className="mesa-absence-dot" /> Ausente <strong>{selected.presence!.ausente}</strong></span>
                  <small>{selected.presence!.total ?? selected.presence!.presente + selected.presence!.ausente} sessões registradas</small>
                </> : <small>Sem sessões registradas neste exercício.</small>}</div>
              </div>
              <div className="mesa-activity-header"><div><span className="mesa-eyebrow">Produção legislativa</span><h3>Atividades</h3></div><span className="mesa-activity-total"><strong>{selected.activities?.total ?? 0}</strong> no total</span></div>
              <div className="mesa-activity-list">{activityEntries.map(([label, count], index) => <div className="mesa-activity-row" key={label}><span className="mesa-activity-name"><span className={`mesa-activity-icon mesa-activity-icon--${index}`}><FileText size={14} /></span>{label}</span><strong>{count}</strong></div>)}</div>
            </>}
            <dl className="mesa-personal-facts">{facts.map(([label, value]) => <div className="mesa-profile-fact" key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
            <div className="mesa-drawer-action">
              <Link href={`/vereadores/${encodeURIComponent(selected.slug || selected.id)}`} className="mesa-profile-link" onClick={() => setSelectedId(null)}>Ver perfil completo <ArrowRight size={16} /></Link>
              <Link href="/contato" className="mesa-contact-link" onClick={() => setSelectedId(null)}>Entre em contato com a Câmara</Link>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>}
    </Dialog.Root>
  );
}
