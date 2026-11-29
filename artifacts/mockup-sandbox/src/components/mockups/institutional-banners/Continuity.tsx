import React, { useState } from "react";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Eye,
  Facebook,
  Instagram,
  MessageCircle,
  Youtube,
} from "lucide-react";
import "./_group.css";
import "./Continuity.css";

const LINKS = {
  instagram: "https://www.instagram.com/camaramunicipaldeespinosa/",
  facebook: "https://www.facebook.com/share/172gBRcpiS/",
  youtube: "https://www.youtube.com/@TVC%C3%A2maraMunicipalEsp",
  transparencia: "https://cmespinosa.cidadesmg.com.br/portaltransparencia/index.xhtml",
  radar: "https://radar.tce.mt.gov.br/",
  tce: "https://www.tce.mg.gov.br/",
};

function ExternalLink({
  href,
  className,
  children,
  label,
}: {
  href: string;
  className: string;
  children: React.ReactNode;
  label: string;
}) {
  return (
    <a
      className={className}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
    >
      {children}
    </a>
  );
}

function SocialLink({
  href,
  title,
  description,
  tone,
  children,
}: {
  href: string;
  title: string;
  description: string;
  tone: string;
  children: React.ReactNode;
}) {
  return (
    <ExternalLink
      href={href}
      className={`continuity-social continuity-social--${tone}`}
      label={`${title}: ${description}`}
    >
      <span className="continuity-social-icon">{children}</span>
      <span className="continuity-social-copy">
        <strong>{title}</strong>
        <small>{description}</small>
      </span>
      <ArrowUpRight aria-hidden="true" className="continuity-social-arrow" size={17} />
    </ExternalLink>
  );
}

export function Continuity() {
  const [activeSlide, setActiveSlide] = useState(0);

  return (
    <section className="continuity-section" aria-label="Redes sociais e serviços do Legislativo">
      <div className="continuity-wrap">
        <header className="continuity-heading">
          <div>
            <span className="continuity-kicker">Câmara Municipal de Espinosa</span>
            <h2>Informação, participação e transparência</h2>
          </div>
          <span className="continuity-heading-mark" aria-hidden="true">
            <ArrowDownRight size={21} />
          </span>
        </header>

        <div className="continuity-layout">
          <aside className="continuity-socials" aria-label="Redes sociais da Câmara">
            <div className="continuity-column-label">
              <span>ACOMPANHE</span>
              <span className="continuity-label-rule" />
            </div>
            <SocialLink
              href={LINKS.instagram}
              title="Instagram"
              description="Siga nossa página"
              tone="instagram"
            >
              <Instagram size={21} strokeWidth={2} />
            </SocialLink>
            <SocialLink
              href={LINKS.facebook}
              title="Facebook"
              description="Curta nossa página"
              tone="facebook"
            >
              <Facebook size={21} fill="currentColor" strokeWidth={1.5} />
            </SocialLink>
            <SocialLink
              href={LINKS.youtube}
              title="YouTube"
              description="Sessões da Câmara"
              tone="youtube"
            >
              <Youtube size={22} />
            </SocialLink>
            <p className="continuity-social-note">
              Acompanhe os canais oficiais do Legislativo municipal.
            </p>
          </aside>

          <div className="continuity-main">
            <div className={`continuity-feature ${activeSlide === 1 ? "is-transparency" : ""}`}>
              <div className="continuity-feature-copy">
                <span className="continuity-feature-eyebrow">
                  {activeSlide === 0 ? "PARTICIPAÇÃO LEGISLATIVA" : "ACESSO À INFORMAÇÃO"}
                </span>
                <h3>
                  {activeSlide === 0 ? (
                    <>Sessões<br />da Câmara</>
                  ) : (
                    <>Portal da<br />Transparência</>
                  )}
                </h3>
                <p>
                  {activeSlide === 0
                    ? "Acompanhe as transmissões e o trabalho dos vereadores."
                    : "Consulte informações públicas da Câmara Municipal."}
                </p>
                {activeSlide === 0 ? (
                  <ExternalLink
                    href={LINKS.youtube}
                    className="continuity-primary-action"
                    label="Acessar as transmissões das sessões no YouTube"
                  >
                    <span>Ver transmissões</span>
                    <ArrowRight size={16} aria-hidden="true" />
                  </ExternalLink>
                ) : (
                  <ExternalLink
                    href={LINKS.transparencia}
                    className="continuity-primary-action"
                    label="Acessar o Portal da Transparência da Câmara"
                  >
                    <span>Acessar portal</span>
                    <ArrowRight size={16} aria-hidden="true" />
                  </ExternalLink>
                )}
              </div>
              <div className="continuity-feature-art" aria-hidden="true">
                <div className="continuity-art-ring continuity-art-ring--outer" />
                <div className="continuity-art-ring continuity-art-ring--inner" />
                <span className="continuity-art-icon">
                  {activeSlide === 0 ? <Youtube size={43} /> : <Eye size={43} />}
                </span>
                <span className="continuity-art-caption">
                  {activeSlide === 0 ? "CÂMARA EM FOCO" : "DADOS PÚBLICOS"}
                </span>
              </div>
              <div className="continuity-carousel-controls" aria-label="Destaques">
                <button
                  type="button"
                  aria-label="Mostrar Sessões da Câmara"
                  aria-pressed={activeSlide === 0}
                  className={activeSlide === 0 ? "is-active" : ""}
                  onClick={() => setActiveSlide(0)}
                />
                <button
                  type="button"
                  aria-label="Mostrar Portal da Transparência"
                  aria-pressed={activeSlide === 1}
                  className={activeSlide === 1 ? "is-active" : ""}
                  onClick={() => setActiveSlide(1)}
                />
                <span>{activeSlide + 1} / 2</span>
              </div>
            </div>

            <div className="continuity-access">
              <div className="continuity-access-heading">
                <div>
                  <span className="continuity-access-kicker">SERVIÇOS E CONTROLE</span>
                  <h3>Acessos importantes</h3>
                </div>
                <span className="continuity-access-aside">Canais de atendimento e consulta</span>
              </div>
              <div className="continuity-mini-grid">
                <a
                  href="/ouvidoria"
                  className="continuity-mini continuity-mini--ombudsman"
                  aria-label="Acessar a Ouvidoria"
                >
                  <span className="continuity-mini-icon">
                    <MessageCircle size={21} strokeWidth={1.9} />
                  </span>
                  <span className="continuity-mini-copy">
                    <strong>Ouvidoria</strong>
                    <small>Fale com a Câmara</small>
                  </span>
                  <ArrowUpRight className="continuity-mini-arrow" size={15} aria-hidden="true" />
                </a>
                <ExternalLink
                  href={LINKS.radar}
                  className="continuity-mini continuity-mini--radar"
                  label="Acessar Radar da Transparência Pública — site externo"
                >
                  <span className="continuity-mini-logo continuity-mini-logo--radar">
                    <img src="/__mockup/images/radar-transparencia.png" alt="Radar da Transparência Pública" />
                  </span>
                  <span className="continuity-mini-copy">
                    <strong>Radar da Transparência</strong>
                    <small>Consulta externa</small>
                  </span>
                  <ArrowUpRight className="continuity-mini-arrow" size={15} aria-hidden="true" />
                </ExternalLink>
                <ExternalLink
                  href={LINKS.tce}
                  className="continuity-mini continuity-mini--tce"
                  label="Acessar Tribunal de Contas de Minas Gerais — site externo"
                >
                  <span className="continuity-mini-logo continuity-mini-logo--tce">
                    <img src="/__mockup/images/tce-mg-logo.png" alt="Tribunal de Contas do Estado de Minas Gerais" />
                  </span>
                  <span className="continuity-mini-copy">
                    <strong>Tribunal de Contas MG</strong>
                    <small>Site externo</small>
                  </span>
                  <ArrowUpRight className="continuity-mini-arrow" size={15} aria-hidden="true" />
                </ExternalLink>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default Continuity;
