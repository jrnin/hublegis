import React from "react";
import { ArrowUpRight, Eye, MessageCircle, Play } from "lucide-react";
import "./_group.css";
import "./Citizen.css";

const externalProps = {
  target: "_blank",
  rel: "noopener noreferrer",
} as const;

function DestinationArrow() {
  return <ArrowUpRight aria-hidden="true" className="citizen-arrow" size={17} />;
}

export function Citizen() {
  return (
    <section className="citizen-section" aria-label="Acessos e serviços da Câmara de Espinosa">
      <div className="citizen-shell">
        <div className="citizen-destinations">
          <a className="citizen-ouvidoria" href="/ouvidoria" aria-label="Ouvidoria: envie sua manifestação">
            <div className="citizen-ouvidoria-top">
              <span className="citizen-feature-label"><MessageCircle size={15} /> PARTICIPAÇÃO CIDADÃ</span>
              <DestinationArrow />
            </div>
            <div className="citizen-ouvidoria-copy">
              <span className="citizen-feature-icon"><MessageCircle size={24} strokeWidth={1.8} /></span>
              <div>
                <h3>Ouvidoria</h3>
                <p>Este espaço também é seu. Envie dúvidas, sugestões, elogios ou reclamações.</p>
              </div>
            </div>
            <span className="citizen-cta">Acessar Ouvidoria <span aria-hidden="true">→</span></span>
            <span className="citizen-orbit citizen-orbit-one" aria-hidden="true" />
            <span className="citizen-orbit citizen-orbit-two" aria-hidden="true" />
          </a>

          <div className="citizen-institutions" aria-label="Acessos a instituições de transparência e controle">
            <a className="citizen-mini citizen-radar" href="https://radar.tce.mt.gov.br/" {...externalProps}>
              <span className="citizen-mini-logo citizen-radar-logo">
                <img src="/__mockup/images/radar-transparencia.png" alt="Radar da Transparência Pública" />
              </span>
              <span className="citizen-mini-copy">
                <span className="citizen-mini-overline">CONSULTA PÚBLICA</span>
                <strong>Radar da Transparência</strong>
                <span>Consulte a plataforma nacional</span>
              </span>
              <DestinationArrow />
            </a>
            <a className="citizen-mini citizen-tce" href="https://www.tce.mg.gov.br/" {...externalProps}>
              <span className="citizen-mini-logo citizen-tce-logo">
                <img src="/__mockup/images/tce-mg-logo.png" alt="Tribunal de Contas do Estado de Minas Gerais" />
              </span>
              <span className="citizen-mini-copy">
                <span className="citizen-mini-overline">CONTROLE EXTERNO</span>
                <strong>Tribunal de Contas MG</strong>
                <span>Conheça o portal do TCE-MG</span>
              </span>
              <DestinationArrow />
            </a>
          </div>
        </div>

        <div className="citizen-quick-access">
          <a className="citizen-session-link" href="https://www.youtube.com/@TVC%C3%A2maraMunicipalEsp" {...externalProps}>
            <span className="citizen-session-icon"><Play size={16} fill="currentColor" /></span>
            <span><strong>Sessões da Câmara</strong><small>Assista às transmissões</small></span>
            <DestinationArrow />
          </a>
          <a className="citizen-transparency-link" href="https://cmespinosa.cidadesmg.com.br/portaltransparencia/index.xhtml" {...externalProps}>
            <span className="citizen-transparency-icon"><Eye size={18} /></span>
            <span><strong>Portal da Transparência</strong><small>Informações públicas municipais</small></span>
            <DestinationArrow />
          </a>
        </div>
      </div>
    </section>
  );
}
