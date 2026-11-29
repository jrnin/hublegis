import { Link } from "wouter";
import { officialLinks } from "@shared/municipality";
import { ArrowUpRight, Eye, MessageCircle, Play, Landmark } from "lucide-react";
import radarLogo from "@/assets/radar-transparencia.png";
import "./InstitutionalAccessCards.css";

const externalProps = {
  target: "_blank",
  rel: "noopener noreferrer",
} as const;

function DestinationArrow() {
  return <ArrowUpRight aria-hidden="true" className="citizen-arrow" size={17} />;
}

export default function InstitutionalAccessCards() {
  return (
    <section className="citizen-section" aria-label="Acessos e serviços da Câmara de Urânia">
      <div className="citizen-shell">
        <div className="citizen-destinations">
          <Link className="citizen-ouvidoria" href="/ouvidoria" aria-label="Ouvidoria: envie sua manifestação">
            <div className="citizen-ouvidoria-top">
              <span className="citizen-feature-label"><MessageCircle aria-hidden="true" size={15} /> PARTICIPAÇÃO CIDADÃ</span>
              <DestinationArrow />
            </div>
            <div className="citizen-ouvidoria-copy">
              <span className="citizen-feature-icon"><MessageCircle aria-hidden="true" size={24} strokeWidth={1.8} /></span>
              <div>
                <h3>Ouvidoria</h3>
                <p>Este espaço também é seu. Envie dúvidas, sugestões, elogios ou reclamações.</p>
              </div>
            </div>
            <span className="citizen-cta">Acessar Ouvidoria <span aria-hidden="true">→</span></span>
            <span className="citizen-orbit citizen-orbit-one" aria-hidden="true" />
            <span className="citizen-orbit citizen-orbit-two" aria-hidden="true" />
          </Link>

          <div className="citizen-side-stack">
            <div className="citizen-institutions" aria-label="Acessos a instituições de transparência e controle">
              <a className="citizen-mini citizen-radar" href="https://radardatransparencia.atricon.org.br/" {...externalProps}>
                <span className="citizen-mini-logo citizen-radar-logo">
                  <img src={radarLogo} alt="Radar da Transparência Pública" />
                </span>
                <span className="citizen-mini-copy">
                  <span className="citizen-mini-overline">CONSULTA PÚBLICA</span>
                  <strong>Radar da Transparência</strong>
                  <span>Consulte a plataforma nacional</span>
                </span>
                <DestinationArrow />
              </a>
              <a className="citizen-mini citizen-tce" href="https://www.tce.sp.gov.br/" {...externalProps}>
                <span className="citizen-mini-logo citizen-tce-logo">
                  <Landmark aria-hidden="true" size={32} />
                </span>
                <span className="citizen-mini-copy">
                  <span className="citizen-mini-overline">CONTROLE EXTERNO</span>
                  <strong>Tribunal de Contas SP</strong>
                  <span>Conheça o portal do TCE-SP</span>
                </span>
                <DestinationArrow />
              </a>
            </div>

            <div className="citizen-quick-access" aria-label="Acessos rápidos">
              <a className="citizen-session-link" href={officialLinks.youtube} {...externalProps}>
                <span className="citizen-session-icon"><Play aria-hidden="true" size={16} fill="currentColor" /></span>
                <span><strong>Sessões da Câmara</strong><small>Assista às transmissões</small></span>
                <DestinationArrow />
              </a>
              <a className="citizen-transparency-link" href={officialLinks.transparency} {...externalProps}>
                <span className="citizen-transparency-icon"><Eye aria-hidden="true" size={18} /></span>
                <span><strong>Portal da Transparência</strong><small>Informações públicas municipais</small></span>
                <DestinationArrow />
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
