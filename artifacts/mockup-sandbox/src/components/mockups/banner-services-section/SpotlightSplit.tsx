import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  BookOpenText,
  Building2,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  ClipboardList,
  FileSearch,
  FileText,
  Landmark,
  Pause,
  Play,
  Scale,
} from "lucide-react";

const services = [
  { title: "Transparência", href: "/transparencia", icon: FileSearch },
  { title: "Emendas impositivas", href: "/emendas-publicas", icon: CircleDollarSign },
  { title: "Atividades", href: "/public/atividades", icon: Scale },
  { title: "Sessões", href: "/public/sessoes", icon: CalendarDays },
  { title: "Documentos", href: "/public/documentos", icon: FileText },
  { title: "Estrutura Organizacional", href: "/estrutura-organizacional", icon: Building2 },
  { title: "Licitações", href: "/licitacoes", icon: ClipboardList },
  { title: "Recursos Humanos", href: "/recursos-humanos", icon: BookOpenText },
];

const slides = [
  {
    eyebrow: "Câmara Municipal de Urânia",
    title: "A vida pública, mais perto de você.",
    description:
      "Acompanhe o trabalho do Legislativo e encontre informações para participar da vida da cidade.",
    action: "Conheça as atividades",
    href: "/public/atividades",
    tag: "Legislativo em foco",
    image: "/__mockup/images/spotlight-split-citizen.png",
  },
  {
    eyebrow: "Participação cidadã",
    title: "Sua cidade também se constrói com a sua voz.",
    description:
      "Consulte as pautas e acompanhe as sessões da Câmara Municipal de Urânia.",
    action: "Ver sessões",
    href: "/public/sessoes",
    tag: "Acompanhe as sessões",
    image: "/__mockup/images/spotlight-split-community.png",
  },
  {
    eyebrow: "Informação pública",
    title: "Informação clara é um direito de todos.",
    description:
      "Acesse documentos, dados e conteúdos públicos em um só lugar.",
    action: "Consultar documentos",
    href: "/public/documentos",
    tag: "Acesso à informação",
    image: "/__mockup/images/spotlight-split-digital.png",
  },
];

export function SpotlightSplit() {
  const [active, setActive] = useState(0);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncPreference = () => setReducedMotion(media.matches);
    syncPreference();
    media.addEventListener("change", syncPreference);
    return () => media.removeEventListener("change", syncPreference);
  }, []);

  useEffect(() => {
    setProgress(0);
    if (paused || reducedMotion) return;
    const started = Date.now();
    const tick = window.setInterval(() => {
      const elapsed = Date.now() - started;
      if (elapsed >= 8000) {
        setActive((current) => (current + 1) % slides.length);
      } else {
        setProgress(elapsed / 8000);
      }
    }, 80);
    return () => window.clearInterval(tick);
  }, [active, paused, reducedMotion]);

  const selectSlide = (index: number) => {
    setActive((index + slides.length) % slides.length);
    setProgress(0);
  };
  const slide = slides[active];
  const nextSlide = slides[(active + 1) % slides.length];

  return (
    <section className="w-full bg-[#f4f5ef] px-4 py-7 sm:px-7 sm:py-10 lg:px-10">
      <div className="mx-auto max-w-[1240px]">
        <div className="mb-3 flex items-center justify-between gap-4">
          <div>
          </div>
          <span className="hidden items-center gap-2 pb-1 text-xs font-medium text-[#68776a] sm:flex">
            <span className="h-2 w-2 rounded-full bg-[#c28d3f]" />
            Informação pública, perto de você
          </span>
        </div>

        <div className="grid gap-4 lg:grid-cols-[1.45fr_1fr]">
          <div className="relative h-[348px] self-start sm:h-[340px]">
            <div
              className="pointer-events-none absolute inset-y-3 left-3 right-0 overflow-hidden rounded-[20px] border border-[#e4c77f]/25 bg-[#0b4d35] opacity-75 blur-[2px] sm:inset-y-4 sm:left-5"
              aria-hidden="true"
            >
              <img
                src={nextSlide.image}
                alt=""
                className="absolute inset-0 h-full w-full object-cover object-[70%_center]"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#0b4d35]/95 via-[#0b4d35]/75 to-[#0b4d35]/20" />
              <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_82%_12%,rgba(240,78,36,.15),transparent_38%),linear-gradient(0deg,rgba(7,59,42,.55),transparent_55%)]" />
              <div className="relative z-10 flex h-full flex-col justify-center px-5 py-6 sm:px-7">
                <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#f0d590]">
                  {nextSlide.tag}
                </p>
                <h3 className="mt-2 max-w-[280px] font-[Georgia,serif] text-2xl leading-tight text-[#fffaf0]">
                  {nextSlide.title}
                </h3>
              </div>
            </div>
            <article
              className="relative z-10 isolate flex h-full w-[calc(100%-24px)] overflow-hidden rounded-[20px] bg-[#0b4d35] text-[#fbf7e9] shadow-[0_16px_45px_-28px_rgba(15,57,37,.5)] sm:w-[calc(100%-40px)]"
              aria-roledescription="carrossel"
              aria-label="Destaques da Câmara Municipal"
            >
            <img
              key={slide.image}
              src={slide.image}
              alt=""
              className="absolute inset-0 h-full w-full object-cover object-[70%_center]"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#0b4d35]/95 via-[#0b4d35]/75 to-[#0b4d35]/15" />
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_82%_12%,rgba(240,78,36,.17),transparent_38%),linear-gradient(0deg,rgba(7,59,42,.65),transparent_58%)]" />
            <div className="relative z-10 flex w-full flex-col justify-between p-4 sm:p-6">
              <div className="max-w-[350px]">
                <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#e4c77f]/35 bg-[#e4c77f]/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.16em] text-[#f0d590]">
                  <Landmark size={13} strokeWidth={1.8} />
                  {slide.eyebrow}
                </div>
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-[.19em] text-[#d7b96f]">
                  {slide.tag}
                </p>
                <h3 className="max-w-[330px] font-[Georgia,serif] text-[27px] leading-[1.08] tracking-[-.04em] text-[#fffaf0] sm:text-[33px]">
                  {slide.title}
                </h3>
                <p className="mt-2 max-w-[315px] text-[13px] leading-[1.35] text-[#e2eae0]/85 sm:text-sm sm:leading-5">
                  {slide.description}
                </p>
                <a
                  href={slide.href}
                  className="mt-3 inline-flex min-h-9 items-center gap-3 rounded-lg bg-[#e4c77f] px-4 py-2 text-[13px] font-bold text-[#193b2b] transition-colors hover:bg-[#f0d99d] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#f6df9d]"
                >
                  {slide.action}
                  <ArrowRight size={16} aria-hidden="true" />
                </a>
              </div>

              <div className="mt-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2" aria-label={`Destaque ${active + 1} de ${slides.length}`}>
                  {slides.map((item, index) => (
                    <button
                      key={item.tag}
                      type="button"
                      onClick={() => selectSlide(index)}
                      aria-label={`Mostrar destaque ${index + 1}: ${item.tag}`}
                      aria-current={active === index ? "true" : undefined}
                    className="group flex h-8 items-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f6df9d]"
                    >
                      <span className="relative h-[3px] w-8 overflow-hidden rounded-full bg-white/30 sm:w-10">
                        {active === index && (
                          <span
                            className="absolute inset-y-0 left-0 rounded-full bg-[#e7c779]"
                            style={{ width: `${reducedMotion ? 100 : progress * 100}%` }}
                          />
                        )}
                      </span>
                    </button>
                  ))}
                  <span className="ml-1 font-mono text-[11px] tracking-wider text-[#e8eadf]/75">
                    0{active + 1} / 0{slides.length}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => selectSlide(active - 1)}
                    aria-label="Destaque anterior"
                    className="grid h-9 w-9 place-items-center rounded-full border border-white/25 text-white transition-colors hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f6df9d]"
                  >
                    <ChevronLeft size={17} />
                  </button>
                  <button
                    type="button"
                    onClick={() => selectSlide(active + 1)}
                    aria-label="Próximo destaque"
                    className="grid h-9 w-9 place-items-center rounded-full border border-white/25 text-white transition-colors hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f6df9d]"
                  >
                    <ChevronRight size={17} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaused((value) => !value)}
                    aria-label={paused ? "Retomar rotação automática" : "Pausar rotação automática"}
                    aria-pressed={paused}
                    className="ml-1 grid h-9 w-9 place-items-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f6df9d]"
                  >
                    {paused ? <Play size={15} fill="currentColor" /> : <Pause size={15} />}
                  </button>
                </div>
              </div>
            </div>
            </article>
          </div>

          <aside className="rounded-[20px] border border-[#e1e5d8] bg-[#fbfcf8] p-4 shadow-[0_12px_38px_-30px_rgba(15,57,37,.5)] sm:p-5">
            <div className="flex items-center justify-between border-b border-[#e6e9df] pb-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[.17em] text-[#728072]">
                  Acesso rápido
                </p>
                <h3 className="mt-1 font-[Georgia,serif] text-[21px] tracking-[-.03em] text-[#183c2b]">
                  Serviços públicos
                </h3>
              </div>
              <div className="grid h-9 w-9 place-items-center rounded-xl bg-[#e9f0e8] text-[#17603f]">
                <Landmark size={19} strokeWidth={1.7} />
              </div>
            </div>

            <nav aria-label="Serviços públicos" className="mt-2 grid grid-cols-2 gap-0">
              {services.map(({ title, href, icon: Icon }, index) => (
                <a
                  key={title}
                  href={href}
                  className="group flex min-h-[58px] items-center gap-2 rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-[#edf3ea] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#a77a36] sm:min-h-[62px] sm:px-2.5"
                >
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#e8f0e7] text-[#17603f] transition-colors group-hover:bg-[#dce9dc]">
                    <Icon size={17} strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[12px] font-semibold leading-[1.25] text-[#274333] sm:text-[13px]">
                      {title}
                    </span>
                    <span className="mt-1 block text-[10px] font-medium text-[#829084]">
                      Acessar serviço
                    </span>
                  </span>
                  <ArrowRight
                    size={13}
                    className="ml-auto shrink-0 text-[#aab4a8] transition-transform group-hover:translate-x-0.5 group-hover:text-[#17603f]"
                    aria-hidden="true"
                  />
                  <span className="sr-only">, serviço {index + 1} de 8</span>
                </a>
              ))}
            </nav>

            <div className="mt-3 flex items-center gap-2 border-t border-[#e6e9df] pt-4 text-[11px] leading-4 text-[#6f7d70]">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#c28d3f]" />
              Encontre os principais serviços da Câmara em um só lugar.
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}
