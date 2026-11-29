import React, { useEffect, useState } from "react";
import {
  Building,
  ChevronRight,
  FileSearch,
  FileText,
  Gavel,
  PieChart,
  Search,
  Zap,
} from "lucide-react";
import "./_group.css";
import "./VideoFeatured.css";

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

export function VideoFeatured() {
  const [paused, setPaused] = useState(prefersReducedMotion);
  const [searchTerm, setSearchTerm] = useState("");
  const normalizedSearch = searchTerm
    .trim()
    .toLocaleLowerCase("pt-BR")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  const filteredServices = quickServices.filter(({ title }) =>
    title
      .toLocaleLowerCase("pt-BR")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .includes(normalizedSearch),
  );

  useEffect(() => {
    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const pauseForPreference = (event: MediaQueryListEvent) => {
      if (event.matches) setPaused(true);
    };

    motionPreference.addEventListener("change", pauseForPreference);
    return () => motionPreference.removeEventListener("change", pauseForPreference);
  }, []);

  return (
    <main className="ps-home ps-video-featured">
      <section className="ps-featured-hero" aria-label="Apresentação">
        <div className="ps-featured-hero__video" aria-hidden="true">
          <iframe
            key={paused ? "paused" : "playing"}
            title="Vídeo decorativo da Câmara Municipal de Espinosa, sem áudio"
            src={`https://www.youtube-nocookie.com/embed/${VIDEO_ID}?start=15&autoplay=${paused ? 0 : 1}&mute=1&loop=1&controls=0&rel=0&modestbranding=1&playsinline=1&playlist=${VIDEO_ID}`}
            allow="autoplay; encrypted-media; picture-in-picture"
            frameBorder="0"
            tabIndex={-1}
          />
        </div>
        <div className="ps-featured-hero__shade" aria-hidden="true" />

        <div className="ps-featured-hero__content">
          <form
            className="ps-featured-search"
            role="search"
            onSubmit={event => {
              event.preventDefault();
              document.getElementById("ps-featured-services")?.scrollIntoView({
                behavior: prefersReducedMotion() ? "auto" : "smooth",
                block: "start",
              });
            }}
          >
            <label className="ps-featured-search__label" htmlFor="ps-featured-search-input">
              O que você deseja encontrar hoje?
            </label>
            <input
              id="ps-featured-search-input"
              className="ps-featured-search__input"
              type="search"
              placeholder="O que você deseja encontrar hoje?"
              value={searchTerm}
              onChange={event => setSearchTerm(event.target.value)}
              aria-describedby="ps-featured-search-help"
              autoComplete="off"
            />
            <span id="ps-featured-search-help" className="ps-featured-search__sr-only">
              A busca filtra os oito serviços rápidos mostrados abaixo.
            </span>
            <button className="ps-featured-search__submit" type="submit" aria-label="Pesquisar serviços">
              <Search size={21} strokeWidth={2.5} aria-hidden="true" />
            </button>
          </form>
          <div
            className="ps-featured-search__suggestions"
            role="group"
            aria-label="Sugestões de busca"
          >
            <span className="ps-featured-search__suggestion-label">Acesso rápido</span>
            {["Transparência", "Atividades", "Sessões", "Documentos"].map(service => (
              <button
                className="ps-featured-search__chip"
                type="button"
                key={service}
                aria-pressed={normalizedSearch === service
                  .toLocaleLowerCase("pt-BR")
                  .normalize("NFD")
                  .replace(/[\u0300-\u036f]/g, "")}
                onClick={() => setSearchTerm(service)}
              >
                {service}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section id="ps-featured-services" className="ps-featured-services" aria-label="Serviços rápidos">
        <div className="ps-featured-services__panel">
          <div className="ps-featured-services__heading">
            <span className="ps-featured-services__eyebrow">Acessos diretos</span>
            <span className="ps-featured-services__rule" aria-hidden="true" />
          </div>
          <nav
            className="ps-featured-services__grid"
            aria-label={`Acessos diretos aos serviços: ${filteredServices.length} resultados`}
          >
            {filteredServices.map(({ title, icon: Icon, href, external }) => (
              <a
                className="ps-featured-services__link"
                href={href}
                key={title}
                target={external ? "_blank" : undefined}
                rel={external ? "noreferrer" : undefined}
                aria-label={external ? `${title} (abre em nova aba)` : title}
              >
                <span className="ps-featured-services__icon" aria-hidden="true">
                  <Icon size={22} strokeWidth={1.9} />
                </span>
                <span className="ps-featured-services__label">{title}</span>
                <ChevronRight
                  className="ps-featured-services__arrow"
                  size={18}
                  aria-hidden="true"
                />
              </a>
            ))}
            {filteredServices.length === 0 && (
              <p className="ps-featured-services__empty">
                Nenhum serviço encontrado. Tente outro termo.
              </p>
            )}
          </nav>
          <p className="ps-featured-services__result-count" aria-live="polite" aria-atomic="true">
            {searchTerm.trim()
              ? `${filteredServices.length} de ${quickServices.length} serviços encontrados`
              : `${quickServices.length} serviços disponíveis`}
          </p>
        </div>
      </section>
    </main>
  );
}
