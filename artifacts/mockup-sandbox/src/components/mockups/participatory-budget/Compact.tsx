import { ArrowRight, Building, HandHeart, MessageCircle, Vote } from "lucide-react";
import "./_group.css";

const benefits = [
  {
    icon: MessageCircle,
    title: "Sua Opinião Conta",
    description: "Participe das decisões que afetam diretamente sua comunidade.",
  },
  {
    icon: HandHeart,
    title: "Transparência Total",
    description: "Acompanhe como os recursos públicos são aplicados na cidade.",
  },
  {
    icon: Building,
    title: "Cidade Melhor",
    description: "Juntos construímos uma Espinosa/MG mais próspera.",
  },
];

/** Compress the original banner while retaining its message, benefits, and CTA. */
export function Compact() {
  return (
    <section
      className="budget-section relative isolate overflow-hidden px-5 py-7 text-white sm:px-8 sm:py-8"
      aria-labelledby="budget-compact-title"
      style={{ background: "linear-gradient(120deg, #1e40af 0%, #1d4ed8 52%, #2563eb 100%)" }}
    >
      <span
        className="pointer-events-none absolute -left-12 -top-16 h-48 w-48 rounded-full bg-white/10 blur-3xl"
        aria-hidden="true"
      />
      <span
        className="pointer-events-none absolute -bottom-20 right-4 h-48 w-48 rounded-full bg-sky-100/10 blur-3xl"
        aria-hidden="true"
      />

      <div className="relative mx-auto max-w-6xl">
        <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between md:gap-8">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-4 sm:gap-5">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/20 backdrop-blur-sm sm:h-14 sm:w-14">
                <Vote className="h-7 w-7 text-white" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="mb-1 text-xs font-semibold uppercase tracking-[0.15em] text-blue-100">
                  Participe das decisões da cidade
                </p>
                <h2
                  id="budget-compact-title"
                  className="text-2xl font-bold leading-tight tracking-tight sm:text-3xl"
                >
                  Orçamento Participativo
                </h2>
                <p className="mt-1 text-sm text-blue-100 sm:text-base">
                  Sua voz importa na construção do futuro de Espinosa/MG.
                </p>
              </div>
            </div>
            <p className="mt-4 max-w-3xl text-sm leading-relaxed text-blue-50 sm:pl-[4.75rem]">
              Participe ativamente dos planejamentos da administração pública. Suas sugestões e opiniões
              são fundamentais para definir as prioridades e investimentos que transformarão nossa cidade.
            </p>
          </div>

          <div className="flex shrink-0 flex-col items-stretch gap-2 pl-0 sm:pl-[4.75rem] md:items-end md:pl-0">
            <a
              href="/pesquisa"
              className="inline-flex min-h-12 items-center justify-center gap-3 rounded-full bg-white px-6 py-3 font-bold text-blue-700 shadow-lg transition duration-200 hover:-translate-y-0.5 hover:bg-blue-50 focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-white"
            >
              <Vote className="h-5 w-5" aria-hidden="true" />
              Participar Agora
              <ArrowRight className="h-5 w-5" aria-hidden="true" />
            </a>
            <span className="text-center text-xs text-blue-100 md:text-right">
              Gratuito e aberto a todos
            </span>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-2.5 sm:grid-cols-3 sm:gap-3">
          {benefits.map(({ icon: Icon, title, description }) => (
            <article
              key={title}
              className="flex items-start gap-3 rounded-xl border border-white/15 bg-white/[0.10] px-4 py-3.5 backdrop-blur-sm sm:py-4"
            >
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/15 text-white">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h3 className="text-sm font-semibold leading-snug text-white">{title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-blue-100">{description}</p>
              </div>
            </article>
          ))}
        </div>

        <p className="mt-4 text-center text-xs leading-relaxed text-blue-100 sm:text-left">
          Contribua para o desenvolvimento da nossa cidade.
        </p>
      </div>
    </section>
  );
}
