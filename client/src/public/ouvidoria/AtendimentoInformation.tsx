import { ArrowRight, Clock3, FileCheck2, Mail, MapPin, MessageCircle, Phone, ShieldCheck, UserRound } from "lucide-react";
import { Link } from "wouter";

const laiDocument = new URL("./regulations/lei-12-527-2011-lai.pdf", import.meta.url).href;
const ouvidoriaResolution = new URL("./regulations/resolucao-178-2023-ouvidoria.pdf", import.meta.url).href;
const esicResolution = new URL("./regulations/resolucao-179-2023-e-sic.pdf", import.meta.url).href;

type LawReference = {
  title: string;
  text: string;
  url: string;
  downloadName?: string;
};

const laws: LawReference[] = [
  {
    title: "Resolução nº 178/2023 · Ouvidoria",
    text: "A decisão final deve ser enviada em até 30 dias, com uma prorrogação justificada por igual período. As unidades têm 5 dias úteis para responder à Ouvidoria, prorrogáveis por igual período.",
    url: ouvidoriaResolution,
    downloadName: "Resolucao-178-2023-Ouvidoria.pdf",
  },
  {
    title: "Resolução nº 179/2023 · e-SIC",
    text: "Acesso imediato quando disponível; caso contrário, até 20 dias, prorrogáveis por mais 10 com justificativa. Recurso em até 10 dias da ciência, decidido pela Presidência em até 5 dias.",
    url: esicResolution,
    downloadName: "Resolucao-179-2023-e-SIC.pdf",
  },
  {
    title: "Lei nº 12.527/2011 · Lei de Acesso à Informação",
    text: "Garante o acesso a informações públicas; prevê atendimento imediato quando possível, prazos de resposta e direito de recurso.",
    url: laiDocument,
    downloadName: "Lei-12.527-2011-LAI.pdf",
  },
  {
    title: "Lei nº 13.709/2018 · LGPD",
    text: "A lei estabelece regras para o tratamento e a proteção de dados pessoais.",
    url: "https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm",
  },
];

export default function AtendimentoInformation({
  ouvidoriaAttachmentsAvailable,
}: {
  ouvidoriaAttachmentsAvailable: boolean;
}) {
  return (
    <>
      <section className="at-metrics" aria-labelledby="at-metrics-title">
        <div className="at-metrics-heading"><h2 id="at-metrics-title">Indicadores de atendimento</h2></div>
        <p className="at-metrics-caption">Não há indicadores oficiais disponíveis nesta página. Nenhum número ilustrativo é apresentado como resultado do atendimento.</p>
        <div className="at-metric-row">
          {["Registros recebidos", "Respondidos", "Respostas no prazo", "Tempo médio"].map((label) =>
            <div className="at-metric" key={label}><span>{label}</span><strong className="at-metric-unavailable">Não disponível</strong></div>)}
        </div>
      </section>

      <section className="at-reports-section" id="relatorios" aria-labelledby="at-reports-title">
        <div className="at-section-heading at-report-heading">
          <div><p className="at-eyebrow">TRANSPARÊNCIA E PRESTAÇÃO DE CONTAS</p><h2 id="at-reports-title">Relatórios de atendimento</h2></div>
          <p>A Resolução nº 178/2023 prevê relatórios bimestrais e anuais da Ouvidoria. Nenhum arquivo oficial está disponível para download nesta página no momento.</p>
        </div>
        <div className="at-report-grid">
          {[
            ["Bimestral", "Manifestações recebidas, motivos, assuntos recorrentes e providências adotadas."],
            ["Anual", "Consolidação anual das atividades e dos atendimentos da Ouvidoria."],
          ].map(([title, description]) => (
            <article className="at-report-card" key={title}>
              <div className="at-report-card-top"><span className="at-report-icon"><FileCheck2 size={19} aria-hidden="true" /></span><span className="at-report-tag">INDISPONÍVEL</span></div>
              <h3>{title}</h3><p>{description}</p>
              <div className="at-report-period"><span>Arquivo oficial</span><strong>Não disponível</strong></div>
              <div className="at-download-actions"><button type="button" disabled>Download indisponível</button></div>
            </article>
          ))}
        </div>
        <p className="at-report-disclaimer">Para consultar os documentos públicos já disponibilizados pela Câmara, <Link href="/documentos">acesse o acervo de documentos <ArrowRight size={14} aria-hidden="true" /></Link>.</p>
      </section>

      <section className="at-rights-section" id="prazos" aria-labelledby="at-rights-title">
        <div className="at-rights-intro">
          <p className="at-eyebrow">SEUS DIREITOS, SEM JURIDIQUÊS</p><h2 id="at-rights-title">O que acontece depois do pedido?</h2>
          <p>Os prazos gerais previstos em lei ajudam você a saber o que esperar. O comprovante informa o prazo específico da sua solicitação.</p>
          <span className="at-rights-badge"><ShieldCheck size={17} aria-hidden="true" /> Regras municipais e legislação federal</span>
        </div>
        <div className="at-law-list">
          {laws.map((law, index) => <article className="at-law-item" key={law.url}>
            <span className="at-law-index" aria-hidden="true">0{index + 1}</span>
            <div><h3>{law.title}</h3><p>{law.text}</p><a
              href={law.url}
              {...(law.downloadName ? { download: law.downloadName } : { target: "_blank", rel: "noopener noreferrer" })}
            >{law.downloadName ? "Baixar documento oficial" : "Ler no Planalto"} <ArrowRight size={14} aria-hidden="true" />{!law.downloadName && <span className="sr-only"> (abre em nova aba)</span>}</a></div>
          </article>)}
        </div>
      </section>

      <section className="at-contact-section" id="at-contato" aria-labelledby="at-contact-title">
        <div className="at-contact-main">
          <p className="at-eyebrow">SE PRECISAR, ESTAMOS POR PERTO</p><h2 id="at-contact-title">Fale com a Câmara.</h2>
          <p>Fale diretamente com a Ouvidoria ou com o Serviço de Informação ao Cidadão.</p>
          <div className="at-contact-actions">
            <a href="mailto:cmuraniaouvidoria@gmail.com"><Mail size={17} aria-hidden="true" /> E-mail da Ouvidoria</a>
            <a href="mailto:esic@cmurania.sp.gov.br"><Mail size={17} aria-hidden="true" /> E-mail do e-SIC</a>
            <Link href="/contato">Página de contato</Link>
            <a href="tel:+551736341177"><Phone size={17} aria-hidden="true" /> Ligar</a>
          </div>
        </div>
        <div className="at-contact-details">
          <div><MapPin size={18} aria-hidden="true" /><p><strong>Presencial</strong><span>Câmara Municipal de Urânia<br />Avenida Presidente Kennedy, 1474, Urânia</span></p></div>
          <div><Clock3 size={18} aria-hidden="true" /><p><strong>Horário de atendimento</strong><span>Segunda a sexta, das 08h30 às 16h</span></p></div>
          <div><Phone size={18} aria-hidden="true" /><p><strong>Telefone</strong><span><a href="tel:+551736341177">(17) 3634-1177</a></span></p></div>
          <div><MessageCircle size={18} aria-hidden="true" /><p><strong>WhatsApp</strong><span><a href="https://wa.me/551736341177" target="_blank" rel="noopener noreferrer">(17) 3634-1177</a></span></p></div>
          <div><UserRound size={18} aria-hidden="true" /><p><strong>Ouvidoria · Júlio César de Oliveira Leite</strong><span><a href="mailto:cmuraniaouvidoria@gmail.com">cmuraniaouvidoria@gmail.com</a></span></p></div>
          <div><UserRound size={18} aria-hidden="true" /><p><strong>e-SIC · Aline e Gimenez de Aquino</strong><span><a href="mailto:esic@cmurania.sp.gov.br">esic@cmurania.sp.gov.br</a></span></p></div>
        </div>
      </section>
      <aside className="at-final-reminder"><ShieldCheck size={19} aria-hidden="true" /><p><strong>Cuide dos seus dados.</strong> Não informe senhas nem dados pessoais desnecessários. O anonimato só é permitido nos tipos elegíveis da Ouvidoria; o e-SIC exige identificação. Para acompanhar, use somente o protocolo. {ouvidoriaAttachmentsAvailable ? "A Ouvidoria aceita documentos opcionais como anexos; o e-SIC não aceita anexos." : "O envio de anexos está indisponível no momento."}</p></aside>
    </>
  );
}