import React from "react";
import {
  Building,
  ChevronRight,
  FileSearch,
  FileText,
  Gavel,
  PieChart,
  Zap,
} from "lucide-react";
import "./_group.css";
import "./Current.css";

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

export function Current() {
  return (
    <main className="ps-home ps-current">
      <section className="ps-current__hero" aria-label="Apresentação">
        <div className="ps-current__video" aria-hidden="true">
          <iframe
            title="Vídeo de fundo da Câmara Municipal"
            src={`https://www.youtube.com/embed/${VIDEO_ID}?start=15&autoplay=1&mute=1&loop=1&controls=0&rel=0&modestbranding=1&playlist=${VIDEO_ID}`}
            allow="autoplay; encrypted-media; picture-in-picture"
            frameBorder="0"
            tabIndex={-1}
          />
        </div>
        <div className="ps-current__overlay" />
        <p className="ps-current__tagline">
          Transparência, participação e democracia ao alcance de todos.
        </p>
      </section>

      <section className="ps-current__services" aria-label="Serviços rápidos">
        <div className="ps-current__container">
          <div className="ps-current__grid">
            {quickServices.map(({ title, icon: Icon, href, external }) => (
              <a
                className="ps-current__card"
                href={href}
                key={title}
                target={external && href !== "#" ? "_blank" : undefined}
                rel={external && href !== "#" ? "noreferrer" : undefined}
                aria-label={external && href !== "#" ? `${title} (abre em nova aba)` : title}
                onClick={event => href === "#" && event.preventDefault()}
              >
                <span className="ps-current__icon" aria-hidden="true">
                  <Icon size={24} />
                </span>
                <span className="ps-current__label">{title}</span>
                <ChevronRight className="ps-current__arrow" size={20} aria-hidden="true" />
              </a>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
