import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowDown, ArrowRight, ArrowUpRight, Building2, Check, ChevronDown, Clock3,
  Download, FileCheck2, FileQuestion, Mail, MapPin, Menu, Phone, Search,
  ShieldCheck, X,
} from "lucide-react";
import "./_group.css";
import "./Atendimento.css";
import "./PortalSystem.css";

type Service = "ouvidoria" | "esic";
type ReportKind = "anual" | "trimestral" | "estatistico";

const laws = [
  {
    title: "Lei nº 13.460/2017 · art. 16",
    text: "Ouvidoria: resposta em até 30 dias, prorrogável uma vez por igual período, com justificativa.",
    url: "https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2017/lei/l13460.htm",
    action: "Ler no Planalto",
  },
  {
    title: "Lei nº 12.527/2011 · art. 11",
    text: "e-SIC: acesso imediato quando possível; caso contrário, até 20 dias, prorrogáveis por mais 10 com justificativa e ciência ao requerente.",
    url: "https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2011/lei/l12527.htm",
    action: "Ler no Planalto",
  },
  {
    title: "Lei nº 13.709/2018 · LGPD",
    text: "A lei estabelece regras para o tratamento e a proteção de dados pessoais.",
    url: "https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm",
    action: "Ler no Planalto",
  },
];

const sampleRows = [
  ["Ouvidoria", 74, 65, "91%", "13 dias"],
  ["e-SIC", 54, 47, "93%", "15 dias"],
];

function saveSampleReport(kind: ReportKind, year: string, period: string, format: "csv" | "html") {
  const title = kind === "anual" ? "Relatório anual" : kind === "trimestral" ? "Relatório trimestral" : "Relatório estatístico";
  const quarterIndex = Math.max(0, ["1º trimestre", "2º trimestre", "3º trimestre", "4º trimestre"].indexOf(period));
  const yearOffset = Math.max(0, 2026 - Number(year));
  const delta = yearOffset * 5 + quarterIndex * 3;
  const reportRows = sampleRows.map(([service, received, answered, onTime, days]) => {
    const receivedValue = Number(received) + delta;
    const answeredValue = Number(answered) + Math.max(0, delta - 2);
    return [service, receivedValue, answeredValue, onTime, days];
  });
  const rows = [
    ["AMOSTRA NÃO OFICIAL — DADOS ILUSTRATIVOS, SEM VALOR DE PRESTAÇÃO DE CONTAS"],
    ["Relatório", title],
    ["Ano", year],
    ["Período", period],
    [],
    ["Serviço", "Recebidas", "Respondidas", "No prazo", "Tempo médio"],
    ...reportRows,
    [],
    ["Observação", "Arquivo demonstrativo; não contém dados individuais nem representa dados oficiais."],
  ];
  const content = format === "csv"
    ? rows.map((row) => row.map((cell) => `"${String(cell ?? "").replaceAll('"', '""')}"`).join(";")).join("\n")
    : `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>${title} — amostra não oficial</title><body style="font:16px Arial,sans-serif;color:#15304d;margin:40px"><h1>${title} · ${year}</h1><p><strong>AMOSTRA NÃO OFICIAL — DADOS ILUSTRATIVOS</strong></p><p>Período: ${period}</p><table border="1" cellspacing="0" cellpadding="10"><tr><th>Serviço</th><th>Recebidas</th><th>Respondidas</th><th>No prazo</th><th>Tempo médio</th></tr>${reportRows.map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join("")}</tr>`).join("")}</table><p>Arquivo demonstrativo; não contém dados individuais nem representa dados oficiais.</p></body></html>`;
  const blob = new Blob([content], { type: format === "csv" ? "text/csv;charset=utf-8" : "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `amostra-nao-oficial-${kind}-${year}.${format}`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function ServiceDialog({ service, close }: { service: Service; close: () => void }) {
  const isOuvidoria = service === "ouvidoria";
  const dialogRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const buttons = dialogRef.current?.querySelectorAll<HTMLButtonElement>("button");
    buttons?.[0]?.focus();
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
      if (event.key === "Tab" && buttons?.length) {
        const first = buttons[0], last = buttons[buttons.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener("keydown", keydown);
    return () => { document.removeEventListener("keydown", keydown); previous?.focus(); };
  }, [close]);
  return (
    <div className="at-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}>
      <section ref={dialogRef} className="at-dialog" role="dialog" aria-modal="true" aria-labelledby="at-dialog-title">
        <button className="at-icon-button at-dialog-close" type="button" onClick={close} aria-label="Fechar aviso"><X size={19} /></button>
        <span className="at-dialog-mark"><ShieldCheck size={23} /></span>
        <p className="at-eyebrow">Demonstração de navegação</p>
        <h2 id="at-dialog-title">{isOuvidoria ? "Falar com a Ouvidoria" : "Pedir acesso à informação"}</h2>
        <p className="at-dialog-intro">Este protótipo não envia, registra nem armazena manifestações. A ação abaixo é apenas demonstrativa.</p>
        <div className="at-notice">
          {isOuvidoria
            ? "O anonimato só é permitido nos tipos de manifestação da Ouvidoria que oferecem essa opção. Confira a opção no fluxo oficial antes de enviar."
            : "No e-SIC, a identificação do requerente é obrigatória. Os anexos estão indisponíveis neste portal."}
        </div>
        <p className="at-dialog-foot">O prazo específico aplicável é informado no comprovante. Evite inserir senhas ou dados pessoais desnecessários.</p>
        <button type="button" className="at-button at-button-primary at-dialog-done" onClick={close}>Entendi <Check size={17} /></button>
      </section>
    </div>
  );
}

function ReportCard({ kind, year, period }: { kind: ReportKind; year: string; period: string }) {
  const descriptions: Record<ReportKind, string> = {
    anual: "Visão consolidada por ano, com recebimentos e respostas.",
    trimestral: "Recorte por trimestre para explorar os dados ilustrativos.",
    estatistico: "Resumo estatístico agregado, sem dados pessoais individuais.",
  };
  const title: Record<ReportKind, string> = { anual: "Anual", trimestral: "Trimestral", estatistico: "Estatístico" };
  return (
    <article className="at-report-card">
      <div className="at-report-card-top"><span className="at-report-icon"><FileCheck2 size={19} /></span><span className="at-report-tag">DEMONSTRATIVO</span></div>
      <h3>{title[kind]}</h3>
      <p>{descriptions[kind]}</p>
      <div className="at-report-period"><span>Recorte</span><strong>{kind === "trimestral" ? `${period} · ${year}` : year}</strong></div>
      <div className="at-download-actions">
        <button type="button" onClick={() => saveSampleReport(kind, year, kind === "trimestral" ? period : "Jan–set", "csv")}><Download size={15} /> Baixar CSV</button>
        <button type="button" onClick={() => saveSampleReport(kind, year, kind === "trimestral" ? period : "Jan–set", "html")}>HTML</button>
      </div>
    </article>
  );
}

export function Atendimento() {
  const [service, setService] = useState<Service | null>(null);
  const [protocol, setProtocol] = useState("");
  const [lookupState, setLookupState] = useState<"idle" | "demo">("idle");
  const [year, setYear] = useState("2026");
  const [period, setPeriod] = useState("1º trimestre");
  const [menuOpen, setMenuOpen] = useState(false);
  function handleLookup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (protocol.trim()) setLookupState("demo");
  }

  return (
    <main className="at-page">
      <a className="at-skip" href="#conteudo">Pular para o conteúdo</a>
      <div className="at-topline"><span>Legislativo municipal, perto de você</span><span>Espinosa · Minas Gerais</span></div>
      <header className="at-header">
        <a className="at-brand" href="#inicio" aria-label="Câmara Municipal de Espinosa, início">
          <img src="/__mockup/images/brasao-espinosa.jpg" alt="" />
          <span><strong>Câmara Municipal</strong><small>de Espinosa · MG</small></span>
        </a>
        <button className="at-menu-toggle" type="button" aria-expanded={menuOpen} aria-label="Abrir navegação" onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X /> : <Menu />}</button>
        <nav className={menuOpen ? "at-nav is-open" : "at-nav"} aria-label="Navegação principal">
          <a onClick={() => setMenuOpen(false)} href="#servicos">Atendimento</a>
          <a onClick={() => setMenuOpen(false)} href="#relatorios">Relatórios</a>
          <a onClick={() => setMenuOpen(false)} href="#prazos">Prazos e direitos</a>
          <a onClick={() => setMenuOpen(false)} href="#contato">Contato</a>
        </nav>
      </header>

      <section id="inicio" className="at-hero">
        <div className="at-hero-inner">
          <div className="at-hero-copy">
            <p className="at-eyebrow"><span className="at-live-dot" /> CANAIS OFICIAIS DE ATENDIMENTO</p>
            <h1>Estamos aqui<br />para <em>orientar você.</em></h1>
            <p className="at-hero-text">Escolha o caminho certo para falar com a Câmara ou pedir uma informação. Sem criar conta, com orientação clara em cada etapa.</p>
            <div className="at-hero-actions">
              <a className="at-button at-button-warm" href="#servicos">Escolher atendimento <ArrowDown size={17} /></a>
              <a className="at-hero-link" href="#acompanhar">Já tenho protocolo <ArrowRight size={16} /></a>
            </div>
            <div className="at-hero-reassurance"><ShieldCheck size={17} /> Informação pública e privacidade tratadas com responsabilidade</div>
          </div>
          <aside className="at-help-card">
            <div className="at-help-card-head"><div className="at-head-icon"><Building2 size={19} /></div><span>PODEMOS AJUDAR?</span></div>
            <h2>Do que você precisa?</h2>
            <p>Vamos indicar o canal adequado para sua solicitação.</p>
            <a href="#servicos" className="at-help-shortcut"><span className="at-shortcut-icon"><MessageIcon /></span><span><strong>Fazer uma manifestação</strong><small>Ouvidoria da Câmara</small></span><ArrowRight size={17} /></a>
            <a href="#servicos" className="at-help-shortcut"><span className="at-shortcut-icon at-shortcut-light"><FileQuestion size={19} /></span><span><strong>Solicitar uma informação</strong><small>Serviço e-SIC</small></span><ArrowRight size={17} /></a>
            <div className="at-help-card-foot"><Clock3 size={15} /> Atendimento presencial: dias de expediente, 07h às 13h</div>
          </aside>
        </div>
      </section>

      <div className="at-content" id="conteudo">
        <section className="at-services-section" id="servicos" aria-labelledby="at-services-title">
          <div className="at-section-heading">
            <div><p className="at-eyebrow">COMECE POR AQUI</p><h2 id="at-services-title">Qual é o seu assunto?</h2></div>
            <p>Não precisa de cadastro. Selecione um serviço e veja como funciona antes de continuar.</p>
          </div>
          <div className="at-service-list">
            <article className="at-service-card at-service-primary">
              <div className="at-service-number">01 <span>OUVIDORIA</span></div>
              <div className="at-service-copy"><h3>Quero fazer uma manifestação</h3><p>Envie uma reclamação, sugestão, elogio ou denúncia relacionada aos serviços e à atuação do Legislativo.</p>
                <div className="at-service-chips"><span>Orientação antes de começar</span><span>Sem criar conta</span></div>
              </div>
              <button type="button" className="at-service-action" onClick={() => setService("ouvidoria")}>Ver como funciona <ArrowRight size={17} /></button>
            </article>
            <article className="at-service-card">
              <div className="at-service-number">02 <span>e-SIC</span></div>
              <div className="at-service-copy"><h3>Quero pedir uma informação</h3><p>Solicite acesso a informações públicas ou documentos da Câmara Municipal.</p>
                <div className="at-service-chips"><span>Identificação obrigatória</span><span>Anexos indisponíveis</span></div>
              </div>
              <button type="button" className="at-service-action" onClick={() => setService("esic")}>Ver como funciona <ArrowRight size={17} /></button>
            </article>
          </div>
          <p className="at-dept-note"><Building2 size={16} /> Os assuntos podem ser direcionados a Contabilidade, Licitação, Administração, Financeiro ou Outros, conforme a opção disponível no fluxo.</p>
        </section>

        <section id="acompanhar" className="at-track-section" aria-labelledby="at-track-title">
          <div className="at-track-info">
            <div className="at-track-icon"><Search size={21} /></div>
            <div><p className="at-eyebrow">ACOMPANHAMENTO</p><h2 id="at-track-title">Já tem um protocolo?</h2><p>Consulte o andamento usando o código que aparece no comprovante.</p></div>
          </div>
          <form className="at-track-form" onSubmit={handleLookup}>
            <label htmlFor="protocol">Código do protocolo</label>
            <div className="at-track-input-row"><input id="protocol" value={protocol} onChange={(event) => { setProtocol(event.target.value); setLookupState("idle"); }} placeholder="Digite seu protocolo" autoComplete="off" /><button type="submit" disabled={!protocol.trim()}>Consultar <ArrowRight size={16} /></button></div>
            <span className="at-privacy-hint"><ShieldCheck size={14} /> Informe apenas o protocolo. Quem tiver o código pode consultar.</span>
          </form>
          {lookupState === "demo" && <div className="at-lookup-result" role="status"><strong>Consulta demonstrativa</strong><span>Este protótipo não consulta protocolos reais nem confirma a existência do código informado.</span><button type="button" onClick={() => setLookupState("idle")} aria-label="Fechar resultado"><X size={16} /></button></div>}
        </section>

        <section className="at-metrics" aria-label="Indicadores ilustrativos">
          <div className="at-metrics-heading"><div><span className="at-data-stamp">DADOS ILUSTRATIVOS · NÃO OFICIAIS</span><h2>Um retrato de exemplo</h2></div><span className="at-metrics-period">Jan–set 2026</span></div>
          <p className="at-metrics-caption">Indicadores demonstrativos, não representam resultados reais nem efetividade do atendimento da Câmara.</p>
          <div className="at-metric-row">
            <div className="at-metric"><span>Registros recebidos</span><strong>128</strong><small>No período ilustrativo</small></div>
            <div className="at-metric"><span>Respondidos</span><strong>112</strong><small>No período ilustrativo</small></div>
            <div className="at-metric"><span>Respostas no prazo</span><strong>92<small>%</small></strong><small>No período ilustrativo</small></div>
            <div className="at-metric"><span>Tempo médio</span><strong>14 <small>dias</small></strong><small>No período ilustrativo</small></div>
          </div>
        </section>

        <section className="at-reports-section" id="relatorios" aria-labelledby="at-reports-title">
          <div className="at-section-heading at-report-heading">
            <div><p className="at-eyebrow">TRANSPARÊNCIA E PRESTAÇÃO DE CONTAS</p><h2 id="at-reports-title">Relatórios de atendimento</h2></div>
            <p>Explore recortes por período. Downloads abaixo são amostras funcionais, identificadas como não oficiais.</p>
          </div>
          <div className="at-report-filters">
            <label>Ano
              <span className="at-select-wrap"><select value={year} onChange={(event) => setYear(event.target.value)}><option>2026</option><option>2025</option><option>2024</option></select><ChevronDown size={15} /></span>
            </label>
            <label>Trimestre
              <span className="at-select-wrap"><select value={period} onChange={(event) => setPeriod(event.target.value)}><option>1º trimestre</option><option>2º trimestre</option><option>3º trimestre</option><option>4º trimestre</option></select><ChevronDown size={15} /></span>
            </label>
            <span className="at-filter-note"><Check size={15} /> Períodos atualizados para {year}</span>
          </div>
          <div className="at-report-grid">
            <ReportCard kind="anual" year={year} period={period} />
            <ReportCard kind="trimestral" year={year} period={period} />
            <ReportCard kind="estatistico" year={year} period={period} />
          </div>
          <p className="at-report-disclaimer"><strong>Atenção:</strong> os arquivos baixados são amostras de demonstração em CSV ou HTML. Não há relatórios oficiais fornecidos para este protótipo. Nenhum dado pessoal individual é disponibilizado.</p>
        </section>

        <section className="at-rights-section" id="prazos" aria-labelledby="at-rights-title">
          <div className="at-rights-intro"><p className="at-eyebrow">SEUS DIREITOS, SEM JURIDIQUÊS</p><h2 id="at-rights-title">O que acontece<br />depois do pedido?</h2><p>Os prazos gerais previstos em lei ajudam você a saber o que esperar. O comprovante informa o prazo específico da sua solicitação.</p><div className="at-rights-badge"><ShieldCheck size={17} /> Referências em legislação federal</div></div>
          <div className="at-law-list">
            {laws.map((law, index) => <article className="at-law-item" key={law.title}><span className="at-law-index">0{index + 1}</span><div><h3>{law.title}</h3><p>{law.text}</p><a href={law.url} target="_blank" rel="noreferrer">{law.action} <ArrowUpRight size={14} /></a></div></article>)}
          </div>
        </section>

        <section className="at-contact-section" id="contato" aria-labelledby="at-contact-title">
          <div className="at-contact-main">
            <p className="at-eyebrow">SE PRECISAR, ESTAMOS POR PERTO</p><h2 id="at-contact-title">Fale com a Câmara.</h2>
            <p>Escolha o canal mais conveniente para receber orientação sobre o atendimento.</p>
            <div className="at-contact-actions"><a href="mailto:ouvidoria@camaradeespinosa.mg.gov.br"><Mail size={17} /> Enviar e-mail</a><a href="tel:+553891470017"><Phone size={17} /> Ligar para a Câmara</a></div>
          </div>
          <div className="at-contact-details">
            <div><MapPin size={18} /><p><strong>Presencial</strong><span>Câmara Municipal de Espinosa<br />Av. João Araújo Lins, 65, Centro</span></p></div>
            <div><Clock3 size={18} /><p><strong>Horário</strong><span>07h às 13h, nos dias de expediente</span></p></div>
            <div><Mail size={18} /><p><strong>E-mail</strong><span>ouvidoria@camaradeespinosa.mg.gov.br</span></p></div>
            <div><Phone size={18} /><p><strong>Telefone</strong><span>(38) 9147-0017</span></p></div>
          </div>
        </section>

        <aside className="at-final-reminder"><ShieldCheck size={19} /><p><strong>Cuide dos seus dados.</strong> Não informe senhas nem dados pessoais desnecessários. Para acompanhar, use somente o protocolo. Não envie documentos por outros canais sem orientação oficial.</p></aside>
      </div>
      <footer className="at-footer"><div className="at-footer-brand"><img src="/__mockup/images/brasao-espinosa.jpg" alt="" /><span><strong>Câmara Municipal de Espinosa</strong><small>Transparência, participação e serviço público.</small></span></div><span>Portal de atendimento · Protótipo demonstrativo</span><a href="#inicio">Voltar ao início <ArrowUpRight size={14} /></a></footer>
      {service && <ServiceDialog service={service} close={() => setService(null)} />}
    </main>
  );
}

function MessageIcon() {
  return <FileCheck2 size={19} />;
}

export default Atendimento;