import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CalendarDays,
  ChevronDown,
  FileText,
  Landmark,
  X,
} from "lucide-react";
import { getCouncilorsForYear, type DemoCouncilor } from "./_data";
import "./_group.css";
import "./_mesa.css";

const activityLabels: Record<string, string> = {
  indicacoes: "Indicações",
  requerimentos: "Requerimentos",
  oficios: "Ofícios",
  emendas: "Emendas",
  projetosLei: "Projetos de Lei",
  mocoes: "Moções",
};

const years = [2026, 2025, 2024, 2023, 2022];

function Portrait({ councilor, className = "" }: { councilor: DemoCouncilor; className?: string }) {
  return (
    <img
      className={`mesa-portrait ${className}`}
      src={councilor.profileImageUrl}
      alt={`Retrato ilustrativo de ${councilor.name}`}
    />
  );
}

function CouncilorCard({
  councilor,
  featured = false,
  onSelect,
}: {
  councilor: DemoCouncilor;
  featured?: boolean;
  onSelect: (councilor: DemoCouncilor, element: HTMLButtonElement) => void;
}) {
  return (
    <button
      className={`mesa-person-card${featured ? " mesa-person-card--featured" : ""}`}
      onClick={(event) => onSelect(councilor, event.currentTarget)}
      aria-label={`Ver detalhes de ${councilor.name}, ${councilor.office}`}
      data-testid={`mesa-card-${councilor.id}`}
    >
      <span className="mesa-card-photo-wrap">
        <Portrait councilor={councilor} />
        {featured && <span className="mesa-office-pill">{councilor.office}</span>}
      </span>
      <span className="mesa-card-name">{councilor.name}</span>
      {!featured && <span className="mesa-card-office">{councilor.office}</span>}
      <span className="mesa-card-stats">
        <span>
          <span className="mesa-stat-label">Presença</span>
          <strong>{councilor.presence.percentage}%</strong>
        </span>
        <span className="mesa-card-activity">
          <span className="mesa-stat-label">Atividades</span>
          <strong>{councilor.activities.total}</strong>
        </span>
      </span>
      <span className="mesa-card-hint">Ver perfil <ArrowRight size={13} aria-hidden="true" /></span>
    </button>
  );
}

export function MesaDrawer() {
  const [year, setYear] = useState(2026);
  const [selected, setSelected] = useState<DemoCouncilor | null>(null);
  const [fullProfile, setFullProfile] = useState(false);
  const [returnFocus, setReturnFocus] = useState<HTMLButtonElement | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLElement>(null);
  const councilors = useMemo(() => getCouncilorsForYear(year), [year]);
  const board = councilors.filter((councilor) => councilor.isBoard);
  const others = councilors.filter((councilor) => !councilor.isBoard);

  const openDetails = (councilor: DemoCouncilor, element: HTMLButtonElement) => {
    setReturnFocus(element);
    setSelected(councilor);
    setFullProfile(false);
  };

  const closeDetails = () => {
    setSelected(null);
    setFullProfile(false);
  };

  useEffect(() => {
    if (!selected) {
      returnFocus?.focus();
      return;
    }
    closeRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeDetails();
      }
      if (event.key === "Tab" && drawerRef.current) {
        const focusable = Array.from(
          drawerRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
          ),
        ).filter((element) => !element.hasAttribute("hidden"));
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [selected, fullProfile]);

  const handleYearChange = (nextYear: number) => {
    setYear(nextYear);
    closeDetails();
  };

  const attendanceTotal = selected ? selected.presence.presente + selected.presence.ausente : 0;
  const activityEntries = selected
    ? Object.entries(selected.activities).filter(([key]) => key !== "total")
    : [];

  return (
    <section className="mesa-section" aria-labelledby="mesa-heading">
      <div className="mesa-shell">
        <div className="mesa-topline">
          <div className="mesa-brand">
            <span className="mesa-brand-mark"><Landmark size={17} /></span>
            <span>Câmara Municipal de <strong>Espinosa</strong></span>
          </div>
          <label className="mesa-year-select">
            <CalendarDays size={15} aria-hidden="true" />
            <span>Exercício</span>
            <span className="mesa-select-control">
              <select
                value={year}
                onChange={(event) => handleYearChange(Number(event.target.value))}
                aria-label="Selecionar exercício"
              >
                {years.map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
              <ChevronDown size={14} aria-hidden="true" />
            </span>
          </label>
        </div>

        <header className="mesa-heading">
          <p className="mesa-eyebrow">Representação legislativa · {year}</p>
          <h1 id="mesa-heading">Vereadores</h1>
          <p className="mesa-intro">Conheça quem representa Espinosa e acompanhe o trabalho da Câmara.</p>
        </header>

        <div className="mesa-section-heading">
          <span className="mesa-heading-rule" />
          <h2><span className="mesa-heading-icon"><Landmark size={16} /></span>Mesa Diretora</h2>
          <span className="mesa-heading-note">Exercício {year}</span>
          <span className="mesa-heading-rule mesa-heading-rule--end" />
        </div>
        <div className="mesa-board-grid">
          {board.map((councilor) => (
            <CouncilorCard key={councilor.id} councilor={councilor} featured onSelect={openDetails} />
          ))}
        </div>

        <div className="mesa-other-header">
          <div>
            <p className="mesa-eyebrow">Representação plural</p>
            <h2>Demais vereadores</h2>
          </div>
          <span className="mesa-count">{others.length} parlamentares</span>
        </div>
        <div className="mesa-other-grid">
          {others.map((councilor) => (
            <CouncilorCard key={councilor.id} councilor={councilor} onSelect={openDetails} />
          ))}
        </div>

        <footer className="mesa-footer">
          <span className="mesa-footer-seal"><Building2 size={14} /></span>
          <span>Portal institucional · Câmara Municipal de Espinosa</span>
          <span className="mesa-disclaimer">Protótipo visual · fotos da referência e dados ilustrativos</span>
        </footer>
      </div>

      {selected && (
        <div className="mesa-overlay" onMouseDown={(event) => {
          if (event.target === event.currentTarget) closeDetails();
        }}>
          <aside
            className="mesa-drawer"
            role="dialog"
            aria-modal="true"
            aria-labelledby="mesa-drawer-name"
            ref={drawerRef}
          >
            <div className="mesa-drawer-top">
              {fullProfile ? (
                <button className="mesa-back-button" onClick={() => setFullProfile(false)}>
                  <ArrowLeft size={16} /> Voltar ao resumo
                </button>
              ) : <span className="mesa-drawer-kicker"><Landmark size={14} /> Perfil parlamentar</span>}
              <button ref={closeRef} className="mesa-close-button" onClick={closeDetails} aria-label="Fechar detalhes">
                <X size={19} />
              </button>
            </div>
            <div className="mesa-drawer-scroll">
              <div className="mesa-drawer-identity">
                <Portrait councilor={selected} className="mesa-drawer-portrait" />
                <div>
                  <span className="mesa-drawer-role">{selected.office}</span>
                  <h2 id="mesa-drawer-name">{selected.name}</h2>
                  <p className="mesa-drawer-party">{selected.partido} <span>·</span> Legislatura {selected.legislature}</p>
                </div>
              </div>

              {fullProfile ? (
                <div className="mesa-full-profile">
                  <p className="mesa-eyebrow">Sobre o mandato</p>
                  <h3>Atuação em Espinosa</h3>
                  <p>{selected.biography}</p>
                  <div className="mesa-profile-fact">
                    <span><Building2 size={15} /> Ocupação</span><strong>{selected.occupation}</strong>
                  </div>
                  <div className="mesa-profile-fact">
                    <span><CalendarDays size={15} /> Legislatura</span><strong>{selected.legislature}</strong>
                  </div>
                  <div className="mesa-profile-note">
                    <FileText size={16} />
                    <span>Os dados e a biografia exibidos são demonstrativos e não correspondem a registros oficiais.</span>
                  </div>
                </div>
              ) : (
                <>
                  <div className="mesa-drawer-section-title">
                    <div><span className="mesa-eyebrow">Resumo do exercício</span><h3>Atuação em {year}</h3></div>
                  </div>
                  <div className="mesa-attendance-panel">
                    <div className="mesa-attendance-primary">
                      <span className="mesa-stat-label">Presença nas sessões</span>
                      <strong>{selected.presence.percentage}<small>%</small></strong>
                    </div>
                    <div className="mesa-attendance-divider" />
                    <div className="mesa-attendance-counts">
                      <span><i className="mesa-presence-dot" /> Presente <strong>{selected.presence.presente}</strong></span>
                      <span><i className="mesa-absence-dot" /> Ausente <strong>{selected.presence.ausente}</strong></span>
                      <small>{attendanceTotal} sessões registradas</small>
                    </div>
                  </div>
                  <div className="mesa-activity-header">
                    <div><span className="mesa-eyebrow">Produção legislativa</span><h3>Atividades</h3></div>
                    <span className="mesa-activity-total"><strong>{selected.activities.total}</strong> no total</span>
                  </div>
                  <div className="mesa-activity-list">
                    {activityEntries.map(([key, count], index) => (
                      <div className="mesa-activity-row" key={key}>
                        <span className="mesa-activity-name">
                          <span className={`mesa-activity-icon mesa-activity-icon--${index}`}><FileText size={14} /></span>
                          {activityLabels[key] || key}
                        </span>
                        <strong>{count}</strong>
                      </div>
                    ))}
                  </div>
                  <div className="mesa-drawer-action">
                    <button onClick={() => setFullProfile(true)}>
                      Ver perfil completo <ArrowRight size={16} />
                    </button>
                    <p>Conheça mais sobre o mandato e a atuação parlamentar.</p>
                  </div>
                </>
              )}
            </div>
            <div className="mesa-drawer-footnote">Câmara Municipal de Espinosa <span>·</span> {year}</div>
          </aside>
        </div>
      )}
    </section>
  );
}
