import React from "react";
import {
  ArrowUpRight,
  ExternalLink,
  Eye,
  MessageCircleMore,
  Radio,
  Youtube,
} from "lucide-react";
import "./_group.css";
import "./Institutional.css";

const destinations = [
  {
    title: "Ouvidoria",
    description: "Envie sua manifestação",
    href: "/ouvidoria",
    kind: "ombudsman",
  },
  {
    title: "Radar da Transparência Pública",
    description: "Consulte o Radar",
    href: "https://radar.tce.mt.gov.br/",
    kind: "radar",
  },
  {
    title: "Tribunal de Contas de MG",
    description: "Acesse o TCE-MG",
    href: "https://www.tce.mg.gov.br/",
    kind: "tce",
  },
];

const socialLinks = [
  {
    name: "Instagram",
    href: "https://www.instagram.com/camaramunicipaldeespinosa/",
    short: "IG",
  },
  {
    name: "Facebook",
    href: "https://www.facebook.com/share/172gBRcpiS/",
    short: "f",
  },
];

function InstitutionalLink({
  href,
  className,
  children,
  ...props
}: React.AnchorHTMLAttributes<HTMLAnchorElement>) {
  const external = href?.startsWith("http");
  return (
    <a
      href={href}
      className={className}
      target={external ? "_blank" : undefined}
      rel={external ? "noopener noreferrer" : undefined}
      {...props}
    >
      {children}
    </a>
  );
}

export function Institutional() {
  return (
    <section className="institutional-section" aria-labelledby="institutional-title">
      <div className="institutional-wrap">
        <header className="institutional-heading">
          <div>
            <span className="institutional-kicker">Câmara Municipal de Espinosa</span>
            <h2 id="institutional-title">Acompanhe. Participe. Consulte.</h2>
          </div>
          <p>Atalhos para falar com a Câmara e acessar informações públicas.</p>
        </header>

        <div className="institutional-cards" aria-label="Acessos institucionais">
          {destinations.map((item, index) => (
            <InstitutionalLink
              key={item.kind}
              href={item.href}
              className={`institutional-card institutional-card-${item.kind}`}
              aria-label={`${item.title}: ${item.description}${item.href.startsWith("http") ? ", abre em nova aba" : ""}`}
            >
              <span className="institutional-card-index">0{index + 1}</span>
              <span className="institutional-card-art" aria-hidden="true">
                {item.kind === "ombudsman" ? (
                  <MessageCircleMore size={31} strokeWidth={1.7} />
                ) : item.kind === "radar" ? (
                  <img
                    src="/__mockup/images/radar-transparencia.png"
                    alt=""
                    className="institutional-logo institutional-logo-radar"
                  />
                ) : (
                  <img
                    src="/__mockup/images/tce-mg-logo.png"
                    alt=""
                    className="institutional-logo institutional-logo-tce"
                  />
                )}
              </span>
              <span className="institutional-card-copy">
                <span className="institutional-card-title">{item.title}</span>
                <span className="institutional-card-description">{item.description}</span>
              </span>
              <span className="institutional-card-arrow" aria-hidden="true">
                {item.href.startsWith("http") ? <ExternalLink size={16} /> : <ArrowUpRight size={17} />}
              </span>
            </InstitutionalLink>
          ))}
        </div>

        <div className="institutional-secondary">
          <div className="institutional-social">
            <div className="institutional-secondary-heading">
              <span className="institutional-section-mark" aria-hidden="true">01</span>
              <div>
                <span className="institutional-eyebrow">Pelas redes</span>
                <h3>Notícias e comunidade</h3>
              </div>
            </div>
            <div className="institutional-social-links">
              {socialLinks.map((link) => (
                <InstitutionalLink
                  key={link.name}
                  href={link.href}
                  className="institutional-social-link"
                  aria-label={`${link.name} da Câmara de Espinosa, abre em nova aba`}
                >
                  <span className={`institutional-social-mark institutional-mark-${link.name.toLowerCase()}`} aria-hidden="true">
                    {link.short}
                  </span>
                  <span>{link.name}</span>
                  <ExternalLink size={13} aria-hidden="true" />
                </InstitutionalLink>
              ))}
            </div>
          </div>

          <InstitutionalLink
            href="https://www.youtube.com/@TVC%C3%A2maraMunicipalEsp"
            className="institutional-session"
            aria-label="Sessões da Câmara no YouTube, abre em nova aba"
          >
            <span className="institutional-session-icon" aria-hidden="true">
              <Youtube size={25} strokeWidth={1.7} />
            </span>
            <span className="institutional-session-copy">
              <span className="institutional-eyebrow">No YouTube</span>
              <strong>Sessões da Câmara</strong>
              <span>Assista às transmissões e acompanhe os trabalhos legislativos.</span>
            </span>
            <ArrowUpRight className="institutional-session-arrow" size={18} aria-hidden="true" />
          </InstitutionalLink>

          <InstitutionalLink
            href="https://cmespinosa.cidadesmg.com.br/portaltransparencia/index.xhtml"
            className="institutional-transparency"
            aria-label="Portal da Transparência Municipal, abre em nova aba"
          >
            <span className="institutional-transparency-icon" aria-hidden="true">
              <Eye size={23} strokeWidth={1.7} />
            </span>
            <span className="institutional-transparency-copy">
              <span className="institutional-eyebrow">Informação pública</span>
              <strong>Portal da Transparência</strong>
            </span>
            <ExternalLink size={15} className="institutional-transparency-arrow" aria-hidden="true" />
          </InstitutionalLink>
        </div>
        <div className="institutional-footnote">
          <Radio size={13} aria-hidden="true" />
          <span>Conteúdo e serviços dos canais oficiais da Câmara e dos órgãos públicos.</span>
        </div>
      </div>
    </section>
  );
}

export default Institutional;
