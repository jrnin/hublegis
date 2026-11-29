import React, { useEffect, useRef, useState } from "react";
import {
  Building,
  ChevronRight,
  FileSearch,
  FileText,
  Gavel,
  Pause,
  PieChart,
  Play,
  Zap,
} from "lucide-react";
import "./_group.css";
import "./ServicesFirst.css";

const VIDEO_ID = "EKR4kbljKco";

const quickServices = [
  {
    title: "Transparência",
    icon: PieChart,
    href: "https://cmespinosa.cidadesmg.com.br/portaltransparencia/index.xhtml",
    external: true,
  },
  { title: "Atividades", icon: Gavel, href: "/public/atividades" },
  { title: "Sessões", icon: Zap, href: "/public/sessoes" },
  { title: "Documentos", icon: FileText, href: "/public/documentos" },
  {
    title: "Estrutura Organizacional",
    icon: Gavel,
    href: "https://cmespinosa.cidadesmg.com.br/portaltransparencia/publica/estruturaOrganizacional/estruturaOrganizacional.xhtml",
    external: true,
  },
  {
    title: "Licitações",
    icon: FileSearch,
    href: "https://cmespinosa.cidadesmg.com.br/portaltransparencia/publica/licitacoesContratacoesECompras/licitacoes/licitacoes.xhtml",
    external: true,
  },
  {
    title: "Recursos Humanos",
    icon: PieChart,
    href: "https://cmespinosa.cidadesmg.com.br/portaltransparencia/publica/recursosHumanos/recursosHumanos.xhtml",
    external: true,
  },
  {
    title: "Controle Interno",
    icon: Building,
    href: "/documentos?tipo=Controle%20Interno",
  },
];

function prefersReducedMotion() {
  return typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function ServicesFirst() {
  const videoRef = useRef<HTMLIFrameElement>(null);
  const [isPlaying, setIsPlaying] = useState(() => !prefersReducedMotion());
  const [videoLoaded, setVideoLoaded] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const respectMotionPreference = (event: MediaQueryList | MediaQueryListEvent) => {
      if (event.matches) setIsPlaying(false);
    };
    respectMotionPreference(mediaQuery);
    mediaQuery.addEventListener?.("change", respectMotionPreference);
    return () => mediaQuery.removeEventListener?.("change", respectMotionPreference);
  }, []);

  useEffect(() => {
    if (!videoLoaded || !videoRef.current?.contentWindow) return;
    videoRef.current.contentWindow.postMessage(
      JSON.stringify({ event: "command", func: isPlaying ? "playVideo" : "pauseVideo", args: [] }),
      "https://www.youtube.com",
    );
  }, [isPlaying, videoLoaded]);

  return (
    <main className="ps-home ps-first">
      <section className="ps-first__layout" aria-label="Acesso aos serviços públicos">
        <div className="ps-first__services">
          <div className="ps-first__heading">
            <span className="ps-first__eyebrow">Câmara Municipal de Espinosa</span>
            <h1>Acesso direto</h1>
          </div>
          <nav className="ps-first__grid" aria-label="Serviços">
            {quickServices.map(({ title, icon: Icon, href, external }) => (
              <a
                className="ps-first__link"
                href={href}
                key={title}
                target={external ? "_blank" : undefined}
                rel={external ? "noreferrer" : undefined}
              >
                <span className="ps-first__icon" aria-hidden="true">
                  <Icon size={23} strokeWidth={2} />
                </span>
                <span className="ps-first__label">{title}</span>
                <ChevronRight className="ps-first__arrow" size={20} aria-hidden="true" />
              </a>
            ))}
          </nav>
        </div>

        <aside className="ps-first__film" aria-label="Apresentação institucional">
          <div className="ps-first__film-media" aria-hidden="true">
            <iframe
              ref={videoRef}
              title="Vídeo aéreo de Espinosa"
              src={`https://www.youtube.com/embed/${VIDEO_ID}?start=15&autoplay=${isPlaying ? 1 : 0}&mute=1&loop=1&controls=0&rel=0&modestbranding=1&playlist=${VIDEO_ID}&enablejsapi=1`}
              allow="autoplay; encrypted-media; picture-in-picture"
              frameBorder="0"
              tabIndex={-1}
              onLoad={() => setVideoLoaded(true)}
            />
          </div>
          <div className="ps-first__film-shade" aria-hidden="true" />
          <div className="ps-first__film-content">
            <span className="ps-first__film-mark" aria-hidden="true" />
            <p className="ps-first__tagline">
              Transparência, participação e democracia ao alcance de todos.
            </p>
            <button
              className="ps-first__motion"
              type="button"
              onClick={() => setIsPlaying((playing) => !playing)}
              aria-label={isPlaying ? "Pausar vídeo" : "Reproduzir vídeo"}
              aria-pressed={isPlaying}
            >
              {isPlaying ? <Pause size={17} aria-hidden="true" /> : <Play size={17} aria-hidden="true" />}
              <span>{isPlaying ? "Pausar vídeo" : "Reproduzir vídeo"}</span>
            </button>
          </div>
        </aside>
      </section>
    </main>
  );
}
