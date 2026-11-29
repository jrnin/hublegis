import { useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  FileQuestion,
  MessageSquareText,
  ShieldCheck,
} from "lucide-react";
import { Link, loadPublicConfig, domainRegistrationAvailability, eligibleTypes } from "./_support";
import type { PublicConfig, PublicDomain } from "./_support";
import "./_group.css";

const services: {
  domain: PublicDomain;
  number: string;
  title: string;
  description: string;
  href: string;
  action: string;
  icon: typeof MessageSquareText;
}[] = [
  {
    domain: "OUVIDORIA",
    number: "01",
    title: "Falar com a Ouvidoria",
    description: "Registre uma manifestação para análise e encaminhamento à unidade responsável da Câmara.",
    href: "/ouvidoria/nova/OUVIDORIA",
    action: "Registrar manifestação",
    icon: MessageSquareText,
  },
  {
    domain: "ESIC",
    number: "02",
    title: "Pedir acesso à informação",
    description: "Solicite informações públicas ou documentos pelo Serviço de Informação ao Cidadão (e-SIC).",
    href: "/ouvidoria/nova/ESIC",
    action: "Fazer pedido de informação",
    icon: FileQuestion,
  },
];

export default function Current() {
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [configError, setConfigError] = useState(false);

  useEffect(() => {
    let current = true;
    loadPublicConfig()
      .then((result) => {
        if (current) {
          setConfig(result);
          setConfigError(false);
        }
      })
      .catch(() => {
        if (current) setConfigError(true);
      });
    return () => {
      current = false;
    };
  }, []);

  return (
    <main className="hl-public hl-home">
      <div className="hl-wrap">
        <section className="hl-home-hero" aria-labelledby="hl-home-title">
          <div className="hl-home-hero-copy">            
            <h1 className="hl-title" id="hl-home-title">Sua voz importa.<br />Acompanhe cada solicitação.</h1>
            <p className="hl-lead">
              Registre uma manifestação na Ouvidoria ou solicite uma informação pública pelo e-SIC.
              Você não precisa criar uma conta.
            </p>
            <div className="hl-home-actions">
              <a href="#hl-services" className="hl-button hl-button-primary">
                Escolher serviço <ArrowDown size={17} aria-hidden="true" />
              </a>
              <Link href="/ouvidoria/consultar" className="hl-button hl-button-secondary">
                <ClipboardCheck size={17} aria-hidden="true" /> Acompanhar solicitação
              </Link>
            </div>
          </div>
          <aside className="hl-home-promise" aria-label="Como funciona o atendimento">
            <div className="hl-home-promise-icon"><ShieldCheck size={23} aria-hidden="true" /></div>
            <p className="hl-kicker">Atendimento oficial</p>
            <h2>Ouvidoria Responsável</h2>
            <p>Mara Luiza Santos Dias</p>
             <p>ouvidoria@camaradeespinosa.mg.gov.br</p>
            <div className="hl-home-promise-note">
              <CheckCircle2 size={17} aria-hidden="true" />
              <span>(38) 9147-0017</span>
            </div>
          </aside>
        </section>

        <section id="hl-services" className="hl-home-section" aria-labelledby="hl-services-title">
          <div className="hl-section-heading">
            <p className="hl-kicker">Escolha o canal</p>
            <h2 id="hl-services-title">Como podemos ajudar?</h2>
            <p>Selecione o serviço adequado para começar. As opções de registro refletem as configurações oficiais da instituição.</p>
          </div>

          {configError && (
            <div className="hl-alert" role="status">
              Não foi possível conferir a disponibilidade agora. Você ainda pode abrir o formulário para consultar as opções atuais.
            </div>
          )}

          <div className="hl-services">
            {services.map((service) => {
              const Icon = service.icon;
              const availability = domainRegistrationAvailability(config, service.domain);
              const availableTypes = eligibleTypes(config, service.domain);
              const canRegister = availability !== false;
              return (
                <article className="hl-service" key={service.domain} aria-labelledby={`service-${service.domain}`}>
                  <div className="hl-service-topline">
                    <span className="hl-service-icon"><Icon size={21} aria-hidden="true" /></span>
                    <span className="hl-index">{service.number} / {service.domain === "ESIC" ? "e-SIC" : "OUVIDORIA"}</span>
                  </div>
                  <h3 id={`service-${service.domain}`}>{service.title}</h3>
                  <p>{service.description}</p>

                  {config && config.units.length > 0 && (
                    <div className="hl-routing">
                      <span className="hl-routing-label">Setores de encaminhamento</span>
                      <div className="hl-type-list" aria-label="Setores disponíveis">
                        {config.units.map((unit) => <span className="hl-type-chip" key={unit.id}>{unit.name}</span>)}
                      </div>
                    </div>
                  )}

                  <div className={`hl-service-status ${availability === true ? "is-open" : availability === false ? "is-closed" : "is-checking"}`} role="status">
                    <span className="hl-status-dot" aria-hidden="true" />
                    {availability === true
                      ? "Recebendo registros"
                      : availability === false
                        ? "Registro temporariamente indisponível"
                        : "Confira as opções de registro"}
                  </div>

                  {availableTypes.length > 0 && (
                    <div className="hl-type-list" aria-label="Tipos disponíveis">
                      {availableTypes.map((type) => (
                        <span className={type.registrationAvailable ? "hl-type-chip" : "hl-type-chip is-unavailable"} key={type.id}>
                          {type.label}
                        </span>
                      ))}
                    </div>
                  )}

                  {canRegister ? (
                    <Link href={service.href} className="hl-cta">
                      {service.action} <ArrowRight size={18} aria-hidden="true" />
                    </Link>
                  ) : (
                    <button type="button" className="hl-cta hl-cta-disabled" disabled>
                      Cadastro indisponível no momento
                    </button>
                  )}
                </article>
              );
            })}
          </div>
        </section>

        <section className="hl-home-section hl-how-section" aria-labelledby="hl-how-title">
          <div className="hl-section-heading">
            <p className="hl-kicker">Simples e seguro</p>
            <h2 id="hl-how-title">Como funciona</h2>
          </div>
          <ol className="hl-how-list">
            <li>
              <span className="hl-how-number">1</span>
              <div><h3>Escolha o serviço</h3><p>Selecione Ouvidoria ou e-SIC e o tipo de registro disponível.</p></div>
            </li>
            <li>
              <span className="hl-how-number">2</span>
              <div><h3>Preencha e envie</h3><p>Informe o assunto, o setor responsável e descreva sua solicitação com clareza.</p></div>
            </li>
            <li>
              <span className="hl-how-number">3</span>
              <div><h3>Guarde o código da manifestação</h3><p>Salve o código (protocolo) que aparece no comprovante para acompanhar o andamento.</p></div>
            </li>
          </ol>
        </section>

        <section className="hl-home-guidance" aria-label="Informações importantes antes de registrar">
          <article>
            <ShieldCheck size={21} aria-hidden="true" />
            <div><h3>Identificação e privacidade</h3><p>O registro anônimo só aparece nos tipos da Ouvidoria que permitem essa opção. Pedidos pelo e-SIC exigem identificação.</p></div>
          </article>
          <article>
            <ClipboardCheck size={21} aria-hidden="true" />
            <div><h3>Acompanhamento por código</h3><p>Para consultar, informe apenas o código da manifestação (protocolo). Quem tiver esse código poderá acompanhar a situação, os prazos e as movimentações públicas.</p></div>
          </article>
          <article>
            <FileQuestion size={21} aria-hidden="true" />
            <div><h3>Prazo e documentos</h3><p>O prazo aplicável é informado no comprovante. O envio de anexos não está disponível neste portal neste momento.</p></div>
          </article>
        </section>

        <section className="hl-consult-band" aria-label="Consultar solicitação já registrada">
          <div>
            <h2><ClipboardCheck size={19} aria-hidden="true" /> Já registrou uma solicitação?</h2>
            <p>Tenha em mãos o código da manifestação (protocolo) que aparece no comprovante.</p>
          </div>
          <Link href="/ouvidoria/consultar" className="hl-button hl-button-primary">
            Consultar manifestação <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </section>

        <p className="hl-home-footnote">
          Evite incluir senhas ou dados pessoais desnecessários na descrição.{" "}
          <Link href="/contato">Precisa de outra orientação? Acesse os canais de contato.</Link>
        </p>
      </div>
    </main>
  );
}