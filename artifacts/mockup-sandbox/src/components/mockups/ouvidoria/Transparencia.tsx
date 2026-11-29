import { useState, type FormEvent } from "react";
import {
  ArrowDownToLine,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Building2,
  ClipboardCheck,
  FileBarChart2,
  FileQuestion,
  Info,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
} from "lucide-react";
import "./_group.css";
import "./Transparencia.css";
import "./PortalSystem.css";

type ReportKind = "anual" | "trimestral" | "estatistico";

const reportNames: Record<ReportKind, string> = {
  anual: "Relatório anual de atendimento",
  trimestral: "Relatório trimestral de manifestações",
  estatistico: "Quadro estatístico de atendimento",
};

function sampleMetrics(kind: ReportKind, year: string, period: string) {
  if (year === "2026" && kind !== "trimestral") return { received: 128, answered: 112, timely: "92%", days: 14 };
  const yearOffset = Number(year) - 2026;
  const quarterOffset = kind === "trimestral" ? Number(period) - 1 : 0;
  const received = Math.max(23, 128 + yearOffset * 9 + quarterOffset * 5);
  const answered = Math.max(18, received - 16 + quarterOffset);
  const timely = `${Math.max(76, Math.min(97, 92 + yearOffset + quarterOffset))}%`;
  const days = Math.max(8, 14 - yearOffset + quarterOffset);
  return { received, answered, timely, days };
}

function downloadSample(kind: ReportKind, year: string, period: string, format: string) {
  const reportTitle = reportNames[kind];
  const periodName = kind === "trimestral" ? `${period}º trimestre de ${year}` : year;
  const metrics = sampleMetrics(kind, year, period);
  const csv = [
    "AMOSTRA NÃO OFICIAL — DADOS ILUSTRATIVOS",
    `Relatório;${reportTitle}`,
    `Período;${periodName}`,
    "Métrica;Valor ilustrativo",
    `Manifestações recebidas;${metrics.received}`,
    `Manifestações respondidas;${metrics.answered}`,
    `Respostas no prazo;${metrics.timely}`,
    `Tempo médio de resposta;${metrics.days} dias`,
    "Nota;Arquivo demonstrativo sem dados pessoais. Não representa prestação de contas oficial.",
  ].join("\r\n");
  const html = `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>${reportTitle} — amostra não oficial</title><body style="font:16px Arial,sans-serif;max-width:760px;margin:48px auto;color:#17364b"><p style="color:#8b4e16;font-weight:bold">AMOSTRA NÃO OFICIAL · DADOS ILUSTRATIVOS</p><h1>${reportTitle}</h1><p>Período: ${periodName}</p><table border="1" cellpadding="10" cellspacing="0"><tr><th>Métrica</th><th>Valor ilustrativo</th></tr><tr><td>Manifestações recebidas</td><td>${metrics.received}</td></tr><tr><td>Manifestações respondidas</td><td>${metrics.answered}</td></tr><tr><td>Respostas no prazo</td><td>${metrics.timely}</td></tr><tr><td>Tempo médio de resposta</td><td>${metrics.days} dias</td></tr></table><p>Arquivo demonstrativo sem dados pessoais. Não representa prestação de contas oficial.</p></body></html>`;
  const blob = new Blob([format === "csv" ? csv : html], {
    type: format === "csv" ? "text/csv;charset=utf-8" : "text/html;charset=utf-8",
  });
  const href = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const suffix = format === "csv" ? "csv" : "html";
  link.href = href;
  link.download = `amostra-nao-oficial-${kind}-${year}${kind === "trimestral" ? `-t${period}` : ""}.${suffix}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(href), 1000);
}

export function Transparencia() {
  const [kind, setKind] = useState<ReportKind>("anual");
  const [year, setYear] = useState("2026");
  const [quarter, setQuarter] = useState("1");
  const [format, setFormat] = useState("csv");
  const [notice, setNotice] = useState("");
  const [protocol, setProtocol] = useState("");
  const [consultResult, setConsultResult] = useState(false);
  const selectedMetrics = sampleMetrics(kind, year, quarter);
  const selectedPeriod = kind === "trimestral" ? `${quarter}º trimestre de ${year}` : year;

  function showServiceMessage(service: string) {
    setNotice(`${service}: este protótipo não recebe nem grava manifestações. A ação de registro está demonstrada apenas para apresentar o serviço; nenhum dado foi enviado. Para atendimento oficial, use os canais institucionais indicados abaixo.`);
    const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
    window.setTimeout(() => document.getElementById("tr-service-notice")?.scrollIntoView({ behavior, block: "nearest" }), 0);
  }

  function submitProtocol(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (protocol.trim().length < 4) {
      setConsultResult(true);
      return;
    }
    setConsultResult(true);
  }

  return (
    <main className="transparencia">
      <div className="tr-topline">
        <div className="tr-topline-inner">
          <span>Portal institucional · Poder Legislativo</span>
          <a href="#tr-contact">Canais de atendimento <ArrowRight size={12} aria-hidden="true" /></a>
        </div>
      </div>
      <header className="tr-header">
        <div className="tr-header-inner">
          <a className="tr-brand" href="#inicio" aria-label="Câmara Municipal de Espinosa, início">
            <img src="/__mockup/images/brasao-espinosa.jpg" alt="" />
            <span className="tr-brand-copy"><strong>Câmara Municipal de Espinosa</strong><span>Minas Gerais · Transparência pública</span></span>
          </a>
          <nav className="tr-nav" aria-label="Navegação principal">
            <a href="#resultados">Resultados</a><a href="#relatorios">Relatórios</a><a href="#direitos">Seus direitos</a><a className="tr-nav-action" href="#tr-consultar">Consultar protocolo</a>
          </nav>
        </div>
      </header>

      <section className="tr-hero" id="inicio" aria-labelledby="tr-title">
        <div className="tr-hero-inner">
          <div>
            <div className="tr-overline">Ouvidoria e Serviço de Informação ao Cidadão</div>
            <h1 id="tr-title">Transparência para acompanhar. Ouvir para melhorar.</h1>
            <p className="tr-hero-copy">Consulte informações sobre atendimento, conheça seus direitos e escolha o canal certo para falar com o Legislativo de Espinosa.</p>
            <div className="tr-hero-actions">
              <a className="tr-button tr-button-primary" href="#relatorios">Explorar relatórios <ArrowRight size={16} aria-hidden="true" /></a>
              <a className="tr-button tr-button-ghost" href="#tr-consultar"><ClipboardCheck size={16} aria-hidden="true" /> Consultar protocolo</a>
            </div>
          </div>
          <aside className="tr-hero-aside">
            <span className="tr-aside-label">Informação pública, sem burocracia</span>
            <div className="tr-aside-title">Acompanhe a atuação da Ouvidoria e do e-SIC.</div>
            <p className="tr-aside-note">Os prazos aplicáveis constam no comprovante de cada solicitação.</p>
            <span className="tr-prototype"><i aria-hidden="true" /> Protótipo demonstrativo</span>
          </aside>
        </div>
      </section>

      <section className="tr-data-band" id="resultados" aria-labelledby="tr-data-title">
        <div className="tr-container">
          <div className="tr-data-head">
            <h2 id="tr-data-title">Panorama do atendimento</h2>
            <span>Dados ilustrativos / não oficiais</span>
          </div>
          <div className="tr-metrics" aria-label="Indicadores ilustrativos, não oficiais">
            <div className="tr-metric"><strong>128</strong><span>Manifestações recebidas</span></div>
            <div className="tr-metric"><strong>112</strong><span>Manifestações respondidas</span></div>
            <div className="tr-metric"><strong>92%</strong><span>Respostas no prazo</span></div>
            <div className="tr-metric"><strong>14 dias</strong><span>Tempo médio de resposta</span></div>
          </div>
          <p className="tr-period">Período demonstrativo: janeiro a setembro de 2026. Valores fictícios para visualização do formato; não representam resultados reais nem efetividade do serviço.</p>
        </div>
      </section>

      <div className="tr-main tr-container">
        <section id="relatorios" aria-labelledby="tr-reports-title">
          <div className="tr-section-intro">
            <div><span className="tr-eyebrow">Prestação de contas</span><h2 id="tr-reports-title">Informação organizada para consulta.</h2></div>
            <p>Explore relatórios por período. Os arquivos disponíveis aqui são demonstrações de formato, criadas no seu navegador e claramente identificadas como não oficiais.</p>
          </div>
          <div className="tr-report-layout">
            <div className="tr-report-box">
              <div className="tr-report-label"><FileBarChart2 size={22} aria-hidden="true" /> Relatórios gerenciais</div>
              <p>Selecione o tipo, o período e o formato para baixar uma amostra ilustrativa, sem dados pessoais.</p>
              <div className="tr-report-fields">
                <div className="tr-field">
                  <label htmlFor="tr-report-kind">Tipo de relatório</label>
                  <select id="tr-report-kind" value={kind} onChange={(e) => setKind(e.target.value as ReportKind)}>
                    <option value="anual">Anual</option><option value="trimestral">Trimestral</option><option value="estatistico">Estatístico</option>
                  </select>
                </div>
                <div className="tr-field">
                  <label htmlFor="tr-report-year">Ano</label>
                  <select id="tr-report-year" value={year} onChange={(e) => setYear(e.target.value)}>
                    <option value="2026">2026</option><option value="2025">2025</option><option value="2024">2024</option>
                  </select>
                </div>
                {kind === "trimestral" && <div className="tr-field"><label htmlFor="tr-report-quarter">Trimestre</label><select id="tr-report-quarter" value={quarter} onChange={(e) => setQuarter(e.target.value)}><option value="1">1º trimestre</option><option value="2">2º trimestre</option><option value="3">3º trimestre</option><option value="4">4º trimestre</option></select></div>}
                <div className="tr-field">
                  <label htmlFor="tr-report-format">Formato do arquivo</label>
                  <select id="tr-report-format" value={format} onChange={(e) => setFormat(e.target.value)}>
                    <option value="csv">CSV (planilha)</option><option value="html">HTML (página)</option>
                  </select>
                </div>
                <button className="tr-download" type="button" onClick={() => downloadSample(kind, year, quarter, format)}><ArrowDownToLine size={15} aria-hidden="true" /> Baixar amostra</button>
              </div>
              <p className="tr-filter-preview" aria-live="polite">Prévia ilustrativa · {selectedPeriod}: {selectedMetrics.received} recebidas, {selectedMetrics.answered} respondidas, {selectedMetrics.timely} no prazo, média de {selectedMetrics.days} dias.</p>
              <div className="tr-demo-note"><Info size={16} aria-hidden="true" /><span>Não há arquivos oficiais disponibilizados neste protótipo. O download é gerado localmente e leva o aviso “AMOSTRA NÃO OFICIAL”.</span></div>
            </div>
            <aside className="tr-unavailable">
              <BookOpen size={22} aria-hidden="true" />
              <h3>Relatórios oficiais</h3>
              <p>Nenhum arquivo oficial foi fornecido para esta demonstração. Não há links de download oficiais disponíveis neste espaço.</p>
              <small>Disponibilidade: não informado</small>
            </aside>
          </div>
        </section>

        <section className="tr-lower" id="direitos">
          <div className="tr-laws">
            <span className="tr-eyebrow">Regras e garantias</span>
            <h2>Seus direitos, em linguagem clara.</h2>
            <div className="tr-law-list">
              <a className="tr-law" href="https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2017/lei/l13460.htm" target="_blank" rel="noreferrer">
                <span className="tr-law-num">01</span><span><span className="tr-law-title">Lei nº 13.460/2017 · art. 16</span><span className="tr-law-desc">Ouvidoria: resposta em até 30 dias, prorrogável uma vez por igual período, com justificativa.</span></span><ArrowUpRight size={16} aria-hidden="true" />
              </a>
              <a className="tr-law" href="https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2011/lei/l12527.htm" target="_blank" rel="noreferrer">
                <span className="tr-law-num">02</span><span><span className="tr-law-title">Lei nº 12.527/2011 · art. 11</span><span className="tr-law-desc">e-SIC: acesso imediato quando possível; caso contrário, resposta em até 20 dias, prorrogável por 10 com justificativa e ciência ao requerente.</span></span><ArrowUpRight size={16} aria-hidden="true" />
              </a>
              <a className="tr-law" href="https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm" target="_blank" rel="noreferrer">
                <span className="tr-law-num">03</span><span><span className="tr-law-title">Lei nº 13.709/2018 · LGPD</span><span className="tr-law-desc">Proteção de dados pessoais e respeito à privacidade no tratamento de informações.</span></span><ArrowUpRight size={16} aria-hidden="true" />
              </a>
            </div>
            <div className="tr-deadlines"><strong>Importante:</strong> os prazos acima são as regras gerais da legislação federal. O prazo específico da sua solicitação é informado no comprovante.</div>
          </div>
          <div className="tr-journey">
            <span className="tr-eyebrow">Como funciona</span>
            <h2>Do pedido à consulta.</h2>
            <ol className="tr-steps">
              <li className="tr-step"><span className="tr-step-number">1</span><div><h3>Escolha o serviço adequado</h3><p>Ouvidoria recebe manifestações; e-SIC atende pedidos de acesso à informação pública.</p></div></li>
              <li className="tr-step"><span className="tr-step-number">2</span><div><h3>Registre sem criar uma conta</h3><p>O anonimato só é permitido nos tipos elegíveis da Ouvidoria. Pedidos e-SIC exigem identificação. O envio de anexos não está disponível neste portal neste momento.</p></div></li>
              <li className="tr-step"><span className="tr-step-number">3</span><div><h3>Guarde o protocolo</h3><p>Use somente o número do protocolo para consultar. Quem tiver esse código poderá ver a situação e as movimentações públicas.</p></div></li>
            </ol>
          </div>
        </section>

        <section className="tr-services" aria-labelledby="tr-services-title">
          <div className="tr-services-head">
            <div><span className="tr-eyebrow">Atendimento ao cidadão</span><h2 id="tr-services-title">Fale com a Câmara.</h2></div>
            <p>Escolha o canal que melhor atende sua necessidade. O portal eletrônico oferece os serviços existentes.</p>
          </div>
          <div className="tr-service-grid">
            <article className="tr-service-card">
              <div className="tr-service-card-top"><span>Ouvidoria</span><ShieldCheck size={18} aria-hidden="true" /></div>
              <h3>Relatar, sugerir ou pedir providências</h3><p>Registre manifestações e contribua para aproximar o Legislativo da população.</p>
              <button type="button" onClick={() => showServiceMessage("Ouvidoria")}>Conhecer o serviço <ArrowRight size={14} aria-hidden="true" /></button>
              <div className="tr-sector-line">Setores: Contabilidade · Licitação · Administração · Financeiro · Outros</div>
            </article>
            <article className="tr-service-card">
              <div className="tr-service-card-top"><span>e-SIC</span><FileQuestion size={18} aria-hidden="true" /></div>
              <h3>Solicitar informação pública</h3><p>Peça acesso a informações e documentos públicos mantidos pela Câmara.</p>
              <button type="button" onClick={() => showServiceMessage("e-SIC")}>Conhecer o serviço <ArrowRight size={14} aria-hidden="true" /></button>
              <div className="tr-sector-line">Identificação obrigatória · envio de anexos indisponível no e-SIC</div>
            </article>
          </div>
          <div id="tr-service-notice" className={`tr-service-disclaimer${notice ? " is-open" : ""}`} role="status" aria-live="polite">{notice}</div>
        </section>
      </div>

      <section className="tr-contact" id="tr-contact">
        <div className="tr-container">
          <div>
            <span className="tr-eyebrow">Atendimento institucional</span>
            <h2>Estamos à disposição.</h2>
            <p className="tr-contact-copy">O portal eletrônico e os canais abaixo são formas de atendimento da Câmara Municipal de Espinosa. Não envie informações pessoais ou documentos por outros canais sem orientação oficial.</p>
          </div>
          <div className="tr-contact-details">
            <div className="tr-contact-item"><MapPin size={17} aria-hidden="true" /><div><strong>Presencial</strong><span>Câmara Municipal de Espinosa<br />Av. João Araújo Lins, 65, Centro</span></div></div>
            <div className="tr-contact-item"><Building2 size={17} aria-hidden="true" /><div><strong>Horário</strong><span>07h às 13h, nos dias de expediente</span></div></div>
            <div className="tr-contact-item"><Mail size={17} aria-hidden="true" /><div><strong>E-mail</strong><a href="mailto:ouvidoria@camaradeespinosa.mg.gov.br">ouvidoria@camaradeespinosa.mg.gov.br</a></div></div>
            <div className="tr-contact-item"><Phone size={17} aria-hidden="true" /><div><strong>Telefone</strong><a href="tel:+553891470017">(38) 9147-0017</a></div></div>
          </div>
        </div>
      </section>

      <section className="tr-consult" id="tr-consultar" aria-labelledby="tr-consult-title">
        <div className="tr-container tr-consult-inner">
          <div><h2 id="tr-consult-title">Já tem um protocolo?</h2><p>Informe apenas o código para consultar. Evite digitar senhas ou outros dados pessoais desnecessários.<br />A consulta real é feita no portal oficial; esta demonstração não acessa registros.</p></div>
          <form className="tr-consult-form" onSubmit={submitProtocol}>
            <label htmlFor="tr-protocol" className="sr-only">Código do protocolo</label>
            <input id="tr-protocol" value={protocol} onChange={(e) => setProtocol(e.target.value)} placeholder="Código do protocolo" autoComplete="off" />
            <button type="submit">Consultar</button>
          </form>
          <div className={`tr-consult-result${consultResult ? " is-visible" : ""}`} role="status" aria-live="polite">
            {protocol.trim().length < 4 ? "Informe um código de protocolo com pelo menos 4 caracteres. Nenhum dado será enviado." : `Demonstração: a consulta do protocolo ${protocol.trim()} não está conectada ao sistema oficial. Nenhuma busca ou gravação foi realizada.`}
          </div>
        </div>
      </section>

      <footer className="tr-footer">
        <div className="tr-container tr-footer-inner">
          <div className="tr-footer-brand"><img src="/__mockup/images/brasao-espinosa.jpg" alt="" /> Câmara Municipal de Espinosa · MG</div>
          <small>Protótipo demonstrativo · Sem integração, envio ou gravação de dados.<br />Consulte os canais institucionais para atendimento oficial.</small>
        </div>
      </footer>
    </main>
  );
}

export default Transparencia;