import { useEffect, useState, type ComponentType } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, Landmark, Pause, Play } from "lucide-react";
import citizen from "./assets/ouvidoria-cidada.webp";
import community from "./assets/banner-community.webp";
import digital from "./assets/banner-digital.webp";

interface Service {
  title: string;
  href: string;
  icon: ComponentType<{ size?: number; className?: string }>;
  external?: boolean;
}

const slides = [
  { eyebrow: "Câmara Municipal de Urânia", title: "A vida pública, mais perto de você.", description: "Acompanhe o trabalho do Legislativo e encontre informações para participar da vida da cidade.", action: "Conheça as atividades", href: "/public/atividades", tag: "Legislativo em foco", image: citizen },
  { eyebrow: "Participação cidadã", title: "Sua cidade também se constrói com a sua voz.", description: "Consulte as pautas e acompanhe as sessões da Câmara Municipal de Urânia.", action: "Ver sessões", href: "/public/sessoes", tag: "Acompanhe as sessões", image: community },
  { eyebrow: "Informação pública", title: "Informação clara é um direito de todos.", description: "Acesse documentos, dados e conteúdos públicos em um só lugar.", action: "Consultar documentos", href: "/public/documentos", tag: "Acesso à informação", image: digital },
];

export function BannerServicesSection({ services, resultSummary }: { services: Service[]; resultSummary: string }) {
  const [active, setActive] = useState(0);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [interacting, setInteracting] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    setProgress(0);
    if (paused || reducedMotion || interacting) return;
    const started = Date.now();
    const timer = window.setInterval(() => {
      const elapsed = Date.now() - started;
      if (elapsed >= 8000) setActive(current => (current + 1) % slides.length);
      else setProgress(elapsed / 8000);
    }, 80);
    return () => window.clearInterval(timer);
  }, [active, paused, reducedMotion, interacting]);

  const selectSlide = (index: number) => {
    setActive((index + slides.length) % slides.length);
    setProgress(0);
  };
  const slide = slides[active];
  const nextSlide = slides[(active + 1) % slides.length];
  const controlClass = "grid h-9 w-9 place-items-center rounded-full border border-white/25 text-white transition-colors hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f6df9d]";

  return (
    <section aria-label="Destaques e acessos diretos aos serviços" className="relative z-10 mx-auto my-10 w-[calc(100%-2rem)] max-w-7xl rounded-2xl border border-[#e1e7e1] bg-[#f4f5ef] p-4 shadow-xl sm:p-6">
      <div className="mb-3 flex justify-end">
        <span className="hidden items-center gap-2 text-xs font-medium text-[#68776a] sm:flex"><span className="h-2 w-2 rounded-full bg-[#c28d3f]" />Informação pública, perto de você</span>
      </div>
      <div className="grid gap-4 lg:grid-cols-[1.45fr_1fr]">
        <div className="relative h-[380px] self-start sm:h-[340px]" onMouseEnter={() => setInteracting(true)} onMouseLeave={() => setInteracting(false)} onFocusCapture={() => setInteracting(true)} onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget)) setInteracting(false); }}>
          <div className="pointer-events-none absolute inset-y-3 left-3 right-0 overflow-hidden rounded-[20px] border border-[#e4c77f]/25 bg-[#0b4d35] opacity-75 blur-[2px] sm:inset-y-4 sm:left-5" aria-hidden="true">
            <img src={nextSlide.image} alt="" className="absolute inset-0 h-full w-full object-cover object-[70%_center]" />
            <div className="absolute inset-0 bg-gradient-to-r from-[#0b4d35]/95 via-[#0b4d35]/75 to-[#0b4d35]/20" />
            <div className="relative flex h-full flex-col justify-center px-5 py-6 sm:px-7">
              <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#f0d590]">{nextSlide.tag}</p>
              <h3 className="mt-2 max-w-[280px] font-[Georgia,serif] text-2xl leading-tight text-[#fffaf0]">{nextSlide.title}</h3>
            </div>
          </div>
          <article className="relative z-10 isolate flex h-full w-[calc(100%-24px)] overflow-hidden rounded-[20px] bg-[#0b4d35] text-[#fbf7e9] shadow-[0_16px_45px_-28px_rgba(15,57,37,.5)] sm:w-[calc(100%-40px)]" aria-roledescription="carrossel" aria-label="Destaques da Câmara Municipal">
            <img key={slide.image} src={slide.image} alt="" className="absolute inset-0 h-full w-full object-cover object-[70%_center]" />
            <div className="absolute inset-0 bg-gradient-to-r from-[#0b4d35]/95 via-[#0b4d35]/75 to-[#0b4d35]/15" />
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_82%_12%,rgba(240,78,36,.17),transparent_38%),linear-gradient(0deg,rgba(7,59,42,.65),transparent_58%)]" />
            <div className="relative z-10 flex w-full flex-col justify-between p-4 sm:p-6">
              <div className="max-w-[350px]">
                <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#e4c77f]/35 bg-[#e4c77f]/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.16em] text-[#f0d590]"><Landmark size={13} />{slide.eyebrow}</div>
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-[.19em] text-[#d7b96f]">{slide.tag}</p>
                <h3 className="max-w-[330px] font-[Georgia,serif] text-[27px] leading-[1.08] tracking-[-.04em] text-[#fffaf0] sm:text-[33px]">{slide.title}</h3>
                <p className="mt-2 max-w-[315px] text-[13px] leading-[1.35] text-[#e2eae0]/85 sm:text-sm sm:leading-5">{slide.description}</p>
                <a href={slide.href} className="mt-3 inline-flex min-h-9 items-center gap-3 rounded-lg bg-[#e4c77f] px-4 py-2 text-[13px] font-bold text-[#193b2b] transition-colors hover:bg-[#f0d99d] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f6df9d]">{slide.action}<ArrowRight size={16} /></a>
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2" aria-label={`Destaque ${active + 1} de ${slides.length}`}>
                  {slides.map((item, index) => (
                    <button key={item.tag} type="button" onClick={() => selectSlide(index)} aria-label={`Mostrar destaque ${index + 1}: ${item.tag}`} aria-current={active === index ? "true" : undefined} className="flex h-8 items-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#f6df9d]">
                      <span className="relative h-[3px] w-6 overflow-hidden rounded-full bg-white/30 sm:w-10">{active === index && <span className="absolute inset-y-0 left-0 rounded-full bg-[#e7c779]" style={{ width: `${reducedMotion || paused || interacting ? 100 : progress * 100}%` }} />}</span>
                    </button>
                  ))}
                  <span className="ml-1 font-mono text-[11px] text-[#e8eadf]/75">0{active + 1} / 0{slides.length}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button type="button" onClick={() => selectSlide(active - 1)} aria-label="Destaque anterior" className={controlClass}><ChevronLeft size={17} /></button>
                  <button type="button" onClick={() => selectSlide(active + 1)} aria-label="Próximo destaque" className={controlClass}><ChevronRight size={17} /></button>
                  <button type="button" onClick={() => setPaused(value => !value)} aria-label={paused ? "Retomar rotação automática" : "Pausar rotação automática"} aria-pressed={paused} className={controlClass}>{paused ? <Play size={15} /> : <Pause size={15} />}</button>
                </div>
              </div>
            </div>
          </article>
        </div>
        <aside className="rounded-[20px] border border-[#e1e5d8] bg-[#fbfcf8] p-4 shadow-[0_12px_38px_-30px_rgba(15,57,37,.5)] sm:p-5">
          <div className="flex items-center justify-between border-b border-[#e6e9df] pb-3">
            <div><p className="text-[10px] font-bold uppercase tracking-[.17em] text-[#728072]">Acesso rápido</p></div>
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-[#e9f0e8] text-[#17603f]"><Landmark size={19} /></div>
          </div>
          <nav aria-label="Serviços públicos" className="mt-2 grid grid-cols-2">
            {services.map(({ title, href, icon: Icon, external }) => (
              <a key={title} href={href} target={external ? "_blank" : undefined} rel={external ? "noopener noreferrer" : undefined} className="group flex min-h-[64px] items-center gap-2.5 rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-[#edf3ea] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#a77a36] sm:min-h-[68px] sm:px-2.5">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[#e8f0e7] text-[#17603f] group-hover:bg-[#dce9dc]"><Icon size={19} /></span>
                <span className="min-w-0"><span className="block text-[13px] font-semibold leading-[1.25] text-[#274333] sm:text-[14px]">{title}</span><span className="mt-1 block text-[11px] text-[#829084] sm:text-xs">Acessar serviço</span></span>
                <ArrowRight size={14} className="ml-auto shrink-0 text-[#aab4a8] transition-transform group-hover:translate-x-0.5" />
                {external && <span className="sr-only"> (abre em nova aba)</span>}
              </a>
            ))}
          </nav>
          {services.length === 0 && <p className="py-6 text-sm text-[#6f7d70]">Nenhum serviço encontrado. Tente outro termo.</p>}
          <p className="mt-3 border-t border-[#e6e9df] pt-4 text-[11px] leading-4 text-[#6f7d70]" role="status" aria-live="polite">{resultSummary}</p>
        </aside>
      </div>
    </section>
  );
}
