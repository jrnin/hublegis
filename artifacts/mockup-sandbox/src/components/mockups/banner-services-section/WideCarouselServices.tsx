import { useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Banknote,
  BookOpenText,
  Building2,
  CalendarDays,
  CirclePause,
  CirclePlay,
  FileSearch,
  FileText,
  Landmark,
  Scale,
  UsersRound,
} from "lucide-react";

const services = [
  {
    title: "Transparência",
    href: "/public/transparencia",
    icon: Scale,
    note: "Dados públicos e prestação de contas",
  },
  {
    title: "Emendas impositivas",
    href: "/emendas-publicas",
    icon: Banknote,
    note: "Consulte as emendas parlamentares",
  },
  {
    title: "Atividades",
    href: "/public/atividades",
    icon: BookOpenText,
    note: "Projetos e atividade legislativa",
  },
  {
    title: "Sessões",
    href: "/public/sessoes",
    icon: CalendarDays,
    note: "Acompanhe o trabalho em plenário",
  },
  {
    title: "Documentos",
    href: "/public/documentos",
    icon: FileText,
    note: "Atas, leis e documentos públicos",
  },
  {
    title: "Estrutura Organizacional",
    href: "/public/estrutura-organizacional",
    icon: Building2,
    note: "Conheça a organização da Câmara",
  },
  {
    title: "Licitações",
    href: "/licitacoes",
    icon: FileSearch,
    note: "Editais e processos de contratação",
  },
  {
    title: "Recursos Humanos",
    href: "/public/recursos-humanos",
    icon: UsersRound,
    note: "Informações sobre pessoal",
  },
];

const stories = [
  {
    eyebrow: "Câmara Municipal de Urânia",
    title: "Acompanhe as decisões que movimentam a cidade.",
    description:
      "Consulte pautas, registros e informações sobre o trabalho legislativo em um só lugar.",
    action: "Explorar sessões",
    href: "/public/sessoes",
    label: "Sessões",
    motif: "sessions",
  },
  {
    eyebrow: "Informação pública",
    title: "Transparência para entender, participar e acompanhar.",
    description:
      "Encontre documentos e dados públicos para acompanhar de perto a atuação da Câmara.",
    action: "Ver documentos",
    href: "/public/documentos",
    label: "Documentos",
    motif: "documents",
  },
  {
    eyebrow: "Participação cidadã",
    title: "O trabalho legislativo começa com a sua atenção.",
    description:
      "Conheça as atividades da Câmara e acompanhe os assuntos em discussão.",
    action: "Conhecer atividades",
    href: "/public/atividades",
    label: "Atividades",
    motif: "activities",
  },
];

function CivicArtwork({ motif }: { motif: string }) {
  return (
    <div className="pointer-events-none absolute inset-y-0 right-0 w-full overflow-hidden md:w-[61%]" aria-hidden="true">
      <svg
        className="absolute right-[-8%] top-1/2 h-[125%] w-[105%] -translate-y-1/2 opacity-[0.94]"
        viewBox="0 0 760 520"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        preserveAspectRatio="xMidYMid slice"
      >
        <circle cx="524" cy="244" r="188" stroke="#9BC7A5" strokeOpacity=".28" />
        <circle cx="524" cy="244" r="146" stroke="#9BC7A5" strokeOpacity=".3" />
        <circle cx="524" cy="244" r="104" stroke="#D2A263" strokeOpacity=".54" />
        <path d="M360 420V222l164-95 164 95v198H360Z" fill="#165E40" stroke="#A5C9A7" strokeWidth="2" />
        <path d="m342 224 182-111 182 111" stroke="#D4AD70" strokeWidth="5" strokeLinecap="round" />
        <path d="M400 420V250h248v170" stroke="#A5C9A7" strokeWidth="2" />
        <path d="M426 420V270h43v150M579 420V270h43v150" fill="#0D4C33" stroke="#A5C9A7" strokeWidth="2" />
        <path d="M492 420V329a32 32 0 0 1 64 0v91" fill="#0D4C33" stroke="#D4AD70" strokeWidth="2" />
        <path d="M514 116v-27m20 27V76m-37 22h55" stroke="#D4AD70" strokeWidth="3" strokeLinecap="round" />
        <path d="M390 453h269" stroke="#A5C9A7" strokeOpacity=".6" strokeWidth="2" />
        {motif === "sessions" && (
          <>
            <path d="M380 186h-73v73M669 343h65v-66" stroke="#E7C68F" strokeWidth="2" />
            <circle cx="308" cy="186" r="5" fill="#E7C68F" />
            <circle cx="734" cy="343" r="5" fill="#E7C68F" />
          </>
        )}
        {motif === "documents" && (
          <>
            <path d="M304 288h62m-62 18h48m-48 18h56" stroke="#E7C68F" strokeWidth="2" strokeLinecap="round" />
            <path d="M292 270v72" stroke="#E7C68F" strokeWidth="2" />
          </>
        )}
        {motif === "activities" && (
          <>
            <path d="m321 345 24-24 18 18 34-40" stroke="#E7C68F" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="397" cy="299" r="5" fill="#E7C68F" />
          </>
        )}
        <path d="M284 458c72-26 127-31 205-29 104 3 165 19 240 7" stroke="#82AD8B" strokeOpacity=".48" strokeWidth="2" />
      </svg>
      <div className="absolute inset-0 bg-gradient-to-r from-[#0b5035] via-[#0b5035]/75 to-transparent md:via-[#0b5035]/35" />
      <div className="absolute inset-0 bg-gradient-to-t from-[#0b5035]/55 via-transparent to-transparent" />
    </div>
  );
}

export function WideCarouselServices() {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const current = stories[active];

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (paused || reducedMotion) return;
    const timer = window.setInterval(() => {
      setActive(index => (index + 1) % stories.length);
    }, 8000);
    return () => window.clearInterval(timer);
  }, [paused, reducedMotion, active]);

  const selectStory = (index: number) => setActive((index + stories.length) % stories.length);

  return (
    <section className="relative isolate overflow-hidden bg-[#f4f6ef] px-4 py-10 text-[#173d2d] sm:px-7 sm:py-14 lg:px-10 lg:py-[4.5rem]">
      <div className="mx-auto max-w-[1240px]">
        <header className="mb-7 flex flex-col justify-between gap-5 sm:mb-9 sm:flex-row sm:items-end">
          <div>
            <p className="mb-3 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.2em] text-[#9a6832]">
              <span className="h-[2px] w-7 bg-[#c6944e]" />
              Portal público
            </p>
            <h2 className="max-w-2xl font-[Georgia,serif] text-[2rem] leading-[1.08] tracking-[-.035em] text-[#173d2d] sm:text-[2.7rem]">
              Informação pública,
              <br className="hidden sm:block" /> perto de você.
            </h2>
          </div>
          <p className="max-w-[340px] text-sm leading-6 text-[#52675b] sm:pb-1">
            Acompanhe o trabalho da Câmara e encontre os serviços mais procurados.
          </p>
        </header>

        <div
          className="relative min-h-[445px] overflow-hidden rounded-[1.6rem] bg-[#0b5035] text-[#f3f2e8] shadow-[0_22px_55px_-35px_rgba(14,58,39,.65)] sm:min-h-[480px] lg:min-h-[510px]"
          aria-roledescription="carrossel"
          aria-label="Destaques da Câmara Municipal"
        >
          <CivicArtwork motif={current.motif} />
          <div className="relative z-10 flex min-h-[445px] flex-col justify-between p-6 sm:min-h-[480px] sm:p-10 lg:min-h-[510px] lg:p-12">
            <div className="max-w-[570px]">
              <p className="mb-6 inline-flex items-center gap-2 rounded-full border border-[#c9d7c8]/35 bg-[#f3f2e8]/[.08] px-3.5 py-2 text-[11px] font-semibold uppercase tracking-[.16em] text-[#e5d2ad] backdrop-blur-sm">
                <Landmark size={14} strokeWidth={1.7} />
                {current.eyebrow}
              </p>
              <h3 key={current.title} className="max-w-[610px] animate-[storyIn_.55s_ease-out_both] font-[Georgia,serif] text-[2.35rem] leading-[1.04] tracking-[-.04em] sm:text-[3.5rem] lg:text-[4rem]">
                {current.title}
              </h3>
              <p key={`${current.title}-description`} className="mt-5 max-w-[440px] animate-[storyIn_.55s_.08s_ease-out_both] text-sm leading-6 text-[#d5e1d4] sm:text-base sm:leading-7">
                {current.description}
              </p>
              <a
                href={current.href}
                className="mt-7 inline-flex min-h-12 items-center gap-3 rounded-full bg-[#e5c17e] px-5 text-sm font-bold text-[#193c2b] transition-transform duration-200 hover:-translate-y-0.5 hover:bg-[#efd39d] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#f0d49e]"
              >
                {current.action}
                <ArrowUpRight size={17} />
              </a>
            </div>

            <div className="mt-10 flex flex-wrap items-end justify-between gap-5 border-t border-[#d8e5d7]/20 pt-5">
              <div className="flex min-w-0 flex-1 flex-col gap-4 sm:max-w-[420px]">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold tracking-wide text-[#d5e1d4]">
                    Destaque {String(active + 1).padStart(2, "0")} <span className="text-[#a9c2aa]">/ {String(stories.length).padStart(2, "0")}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setPaused(value => !value)}
                    className="inline-flex min-h-9 items-center gap-2 rounded-full px-2 text-xs font-semibold text-[#e1e9dd] transition-colors hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e5c17e]"
                    aria-label={paused ? "Retomar rotação automática" : "Pausar rotação automática"}
                    title={paused ? "Retomar rotação automática" : "Pausar rotação automática"}
                  >
                    {paused ? <CirclePlay size={19} /> : <CirclePause size={19} />}
                    <span className="hidden sm:inline">{paused ? "Retomar" : "Pausar"}</span>
                  </button>
                </div>
                <div className="flex gap-2" aria-label="Progresso dos destaques">
                  {stories.map((story, index) => (
                    <button
                      key={story.label}
                      type="button"
                      onClick={() => selectStory(index)}
                      aria-label={`Mostrar destaque ${index + 1}: ${story.label}`}
                      aria-current={index === active ? "true" : undefined}
                      className="group h-3 flex-1 cursor-pointer rounded-full py-[5px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e5c17e]"
                    >
                      <span className="block h-[3px] overflow-hidden rounded-full bg-[#d5e1d4]/35">
                        <span
                          key={`${active}-${index}`}
                          className={`block h-full origin-left rounded-full bg-[#e5c17e] ${index === active && !paused && !reducedMotion ? "animate-[progress_8s_linear_forwards]" : ""}`}
                          style={{ width: index === active ? undefined : index < active ? "100%" : "0%" }}
                        />
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => selectStory(active - 1)}
                  className="flex h-11 w-11 items-center justify-center rounded-full border border-[#d8e5d7]/35 text-[#f4f2e7] transition-colors hover:border-[#e5c17e] hover:bg-[#f3f2e8]/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e5c17e]"
                  aria-label="Destaque anterior"
                >
                  <ArrowLeft size={18} />
                </button>
                <button
                  type="button"
                  onClick={() => selectStory(active + 1)}
                  className="flex h-11 w-11 items-center justify-center rounded-full border border-[#d8e5d7]/35 text-[#f4f2e7] transition-colors hover:border-[#e5c17e] hover:bg-[#f3f2e8]/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e5c17e]"
                  aria-label="Próximo destaque"
                >
                  <ArrowRight size={18} />
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-12 sm:mt-16">
          <div className="mb-5 flex items-end justify-between gap-4 border-b border-[#d6ddd1] pb-4">
            <div>
              <p className="mb-1 text-[10px] font-bold uppercase tracking-[.2em] text-[#9a6832]">Acesso direto</p>
              <h3 className="font-[Georgia,serif] text-[1.65rem] leading-tight tracking-[-.025em] sm:text-2xl">Serviços para você</h3>
            </div>
            <a href="#servicos" className="mb-1 hidden items-center gap-2 text-xs font-bold text-[#176244] hover:text-[#9a6832] sm:inline-flex">
              Todos os serviços <ArrowDown size={14} />
            </a>
          </div>
          <nav id="servicos" aria-label="Serviços públicos da Câmara" className="grid grid-cols-1 gap-x-8 sm:grid-cols-2 lg:grid-cols-4">
            {services.map(({ title, href, icon: Icon, note }, index) => (
              <a
                href={href}
                key={title}
                className="group flex min-h-[86px] items-center gap-4 border-b border-[#d6ddd1] py-4 transition-colors hover:border-[#b6c9b4] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#a77338]"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#e3eadf] text-[#176244] transition-colors group-hover:bg-[#176244] group-hover:text-[#f5f3e8]">
                  <Icon size={20} strokeWidth={1.7} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-[#214735]">{title}</span>
                  <span className="mt-1 block text-xs leading-5 text-[#66796b]">{note}</span>
                </span>
                <span className="text-[10px] font-semibold tabular-nums text-[#9a9f91]">0{index + 1}</span>
              </a>
            ))}
          </nav>
        </div>
      </div>
      <style>{`
        @keyframes progress { from { transform: scaleX(0); } to { transform: scaleX(1); } }
        @keyframes storyIn { from { opacity: .25; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
        @media (prefers-reduced-motion: reduce) {
          *, *::before, *::after { animation-duration: .01ms !important; animation-iteration-count: 1 !important; scroll-behavior: auto !important; }
        }
      `}</style>
    </section>
  );
}
