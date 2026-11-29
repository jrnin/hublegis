import { useEffect, useState, type FormEvent } from "react";
import { Helmet } from "react-helmet";
import { ArrowDown, ArrowRight, Building2, Clock3, FileCheck2, FileQuestion, Search, ShieldCheck } from "lucide-react";
import { Link } from "wouter";
import type { PublicConfig, PublicDomain } from "@shared/ouvidoriaPublic";
import { loadPublicConfig } from "./api";
import { domainRegistrationAvailability, eligibleTypes } from "./types";
import AtendimentoInformation from "./AtendimentoInformation";
import "./atendimento-layout.css";
import "./atendimento-theme.css";

const services: { domain: PublicDomain; title: string; description: string; action: string }[] = [
  {
    domain: "OUVIDORIA",
    title: "Quero fazer uma manifestação",
    description: "Registre uma reclamação, sugestão, elogio, denúncia ou outra manifestação disponível para análise e encaminhamento à unidade responsável.",
    action: "Registrar manifestação",
  },
  {
    domain: "ESIC",
    title: "Quero pedir uma informação",
    description: "Solicite acesso a informações públicas ou documentos da Câmara Municipal pelo Serviço de Informação ao Cidadão.",
    action: "Fazer pedido de informação",
  },
];

type Props = { onConsult: (protocol: string, autoConsult?: boolean) => void };

export default function OuvidoriaHome({ onConsult }: Props) {
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [configError, setConfigError] = useState(false);
  const [protocol, setProtocol] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    setConfigError(false);
    loadPublicConfig()
      .then((result) => {
        if (current) setConfig(result);
      })
      .catch(() => {
        if (current) setConfigError(true);
      });
    return () => { current = false; };
  }, [attempt]);

  function handleLookup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (protocol.trim()) onConsult(protocol.trim(), true);
  }

  return (
    <main className="at-page">
      <Helmet>
        <title>Ouvidoria e e-SIC | Câmara Municipal de Urânia</title>
        <meta name="description" content="Fale com a Ouvidoria, solicite informações pelo e-SIC e acompanhe seu protocolo. Conheça os prazos, seus direitos e os canais oficiais da Câmara Municipal de Urânia." />
      </Helmet>
      <a className="at-skip" href="#at-conteudo">Pular para o conteúdo da Ouvidoria</a>
      <nav className="at-page-nav" aria-label="Nesta página">
        <a href="#servicos">Atendimento</a>
        <a href="#acompanhar">Consultar protocolo</a>
        <a href="#relatorios">Relatórios</a>
        <a href="#prazos">Prazos e direitos</a>        
      </nav>
      <section className="at-hero" aria-labelledby="at-home-title">
        <div className="at-hero-inner">
          <div className="at-hero-copy">
            <p className="at-eyebrow"><span className="at-live-dot" aria-hidden="true" /> CANAIS OFICIAIS DE ATENDIMENTO</p>
            <h1 id="at-home-title">Estamos aqui<br />para <em>orientar você.</em></h1>
            <p className="at-hero-text">Escolha o caminho certo para falar com a Câmara ou pedir uma informação. Sem criar conta, com orientação clara em cada etapa.</p>
            <div className="at-hero-actions">
              <a className="at-button at-button-warm" href="#servicos">Escolher atendimento <ArrowDown size={17} aria-hidden="true" /></a>
              <a className="at-hero-link" href="#acompanhar">Já tenho protocolo <ArrowRight size={16} aria-hidden="true" /></a>
            </div>
            <div className="at-hero-reassurance"><ShieldCheck size={17} aria-hidden="true" /> Informação pública e privacidade tratadas com responsabilidade</div>
          </div>
          <aside className="at-help-card" aria-label="Escolha seu canal de atendimento">
            <div className="at-help-card-head"><div className="at-head-icon"><Building2 size={19} aria-hidden="true" /></div><span>PODEMOS AJUDAR?</span></div>
            <h2>Do que você precisa?</h2>
            <p>Vamos indicar o canal adequado para sua solicitação.</p>
            <a href="#servico-OUVIDORIA" className="at-help-shortcut"><span className="at-shortcut-icon"><FileCheck2 size={19} aria-hidden="true" /></span><span><strong>Fazer uma manifestação</strong><small>Ouvidoria da Câmara</small></span><ArrowRight size={17} aria-hidden="true" /></a>
            <a href="#servico-ESIC" className="at-help-shortcut"><span className="at-shortcut-icon at-shortcut-light"><FileQuestion size={19} aria-hidden="true" /></span><span><strong>Solicitar uma informação</strong><small>Serviço e-SIC</small></span><ArrowRight size={17} aria-hidden="true" /></a>
            <div className="at-help-card-foot"><Clock3 size={15} aria-hidden="true" /> Atendimento presencial: segunda a sexta, das 08h30 às 16h</div>
          </aside>
        </div>
      </section>

      <div className="at-content" id="at-conteudo">
        <section className="at-services-section" id="servicos" aria-labelledby="at-services-title">
          <div className="at-section-heading">
            <div><p className="at-eyebrow">COMECE POR AQUI</p><h2 id="at-services-title">Qual é o seu assunto?</h2></div>
            <p>Não precisa criar uma conta. Os tipos e a disponibilidade de registro refletem as configurações oficiais da instituição.</p>
          </div>
          {configError && (
            <div className="at-config-alert" role="alert">
              <p>Não foi possível conferir a disponibilidade agora. Você pode abrir o formulário para consultar as opções atuais.</p>
              <button type="button" className="at-service-action" onClick={() => setAttempt((value) => value + 1)}>Tentar novamente</button>
            </div>
          )}
          <div className="at-service-list" aria-busy={!config && !configError}>
            {services.map((service, index) => {
              const availability = domainRegistrationAvailability(config, service.domain);
              const types = eligibleTypes(config, service.domain);
              const attachmentsAvailable = config?.attachments.enabled === true &&
                config.attachments.enabledDomains.includes(service.domain);
              const canOpen = availability === true || configError;
              return (
                <article id={`servico-${service.domain}`} className={`at-service-card${index === 0 ? " at-service-primary" : ""}`} key={service.domain} aria-labelledby={`at-title-${service.domain}`}>
                  <div className="at-service-number">0{index + 1}<span>{service.domain === "ESIC" ? "e-SIC" : "OUVIDORIA"}</span></div>
                  <div className="at-service-copy">
                    <h3 id={`at-title-${service.domain}`}>{service.title}</h3>
                    <p>{service.description}</p>
                    <p className="at-availability" role="status">
                      {availability === true ? "Recebendo registros" : availability === false ? "Registro temporariamente indisponível" : configError ? "Disponibilidade não confirmada" : "Verificando disponibilidade…"}
                    </p>
                    <div className="at-service-chips">
                      {service.domain === "ESIC" ? <span>Identificação obrigatória</span> : <span>Anonimato apenas nos tipos permitidos</span>}
                      <span>Sem criar conta</span><span>{attachmentsAvailable ? "Anexos disponíveis" : "Anexos indisponíveis"}</span>
                    </div>
                    {types.length > 0 && <div className="at-service-chips" aria-label="Tipos de registro">
                      {types.map((type) => <span key={type.id}>{type.label}{!type.registrationAvailable && " · indisponível"}</span>)}
                    </div>}
                  </div>
                  {canOpen
                    ? <Link className="at-service-action" href={`/ouvidoria/nova/${service.domain}`}>{availability === true ? service.action : "Conferir formulário"} <ArrowRight size={17} aria-hidden="true" /></Link>
                    : <button className="at-service-action" type="button" disabled>{availability === false ? "Registro indisponível" : "Verificando…"}</button>}
                </article>
              );
            })}
          </div>
          {config && config.units.length > 0 && <p className="at-dept-note"><Building2 size={16} aria-hidden="true" /> Setores de encaminhamento: {config.units.map((unit) => unit.name).join(" · ")}. A opção é selecionada no formulário.</p>}
        </section>

        <section id="acompanhar" className="at-track-section" aria-labelledby="at-track-title">
          <div className="at-track-info">
            <div className="at-track-icon"><Search size={21} aria-hidden="true" /></div>
            <div><p className="at-eyebrow">ACOMPANHAMENTO</p><h2 id="at-track-title">Já tem um protocolo?</h2><p>Consulte o andamento usando o código que aparece no comprovante.</p></div>
          </div>
          <form className="at-track-form" onSubmit={handleLookup}>
            <label htmlFor="at-home-protocol">Código do protocolo</label>
            <div className="at-track-input-row">
              <input id="at-home-protocol" value={protocol} onChange={(event) => setProtocol(event.target.value)} placeholder="Digite seu protocolo" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={40} required aria-describedby="at-home-protocol-hint" />
              <button type="submit" disabled={!protocol.trim()}>Consultar <ArrowRight size={16} aria-hidden="true" /></button>
            </div>
            <span id="at-home-protocol-hint" className="at-privacy-hint"><ShieldCheck size={14} aria-hidden="true" /> Informe apenas o protocolo. Quem tiver o código pode consultar.</span>
          </form>
        </section>

        <AtendimentoInformation
          ouvidoriaAttachmentsAvailable={config?.attachments.enabled === true &&
            config.attachments.enabledDomains.includes("OUVIDORIA")}
        />
      </div>
    </main>
  );
}