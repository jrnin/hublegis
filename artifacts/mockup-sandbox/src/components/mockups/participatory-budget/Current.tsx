import { ArrowRight, Building, HandHeart, MessageCircle, Vote } from "lucide-react";
import "./_group.css";

/** Faithful extraction of the public-homepage Participatory Budget banner. */
export function Current() {
  return (
    <section
      className="budget-section relative isolate overflow-hidden px-4 py-16 text-white"
      aria-labelledby="budget-current-title"
      style={{ background: "linear-gradient(135deg, #1e40af 0%, #3b82f6 50%, #60a5fa 100%)" }}
    >
      <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-10" aria-hidden="true">
        <span className="absolute left-10 top-10 h-32 w-32 rounded-full bg-white blur-xl" />
        <span className="absolute bottom-10 right-10 h-24 w-24 rounded-full bg-white blur-lg" />
        <span className="absolute left-1/4 top-1/2 h-16 w-16 rounded-full bg-white blur-md" />
      </div>

      <div className="relative z-10 mx-auto max-w-7xl text-center">
        <div className="mb-8 inline-flex h-20 w-20 items-center justify-center rounded-full bg-white/20 backdrop-blur-sm">
          <Vote className="h-10 w-10 text-white" aria-hidden="true" />
        </div>

        <h2
          id="budget-current-title"
          className="mb-6 text-4xl font-bold tracking-tight md:text-5xl"
        >
          Orçamento Participativo
        </h2>

        <p className="mx-auto mb-4 max-w-4xl text-xl text-blue-100 md:text-2xl">
          Sua voz importa na construção do futuro de Espinosa/MG.
        </p>

        <p className="mx-auto mb-10 max-w-3xl text-lg leading-relaxed text-blue-50">
          Participe ativamente dos planejamentos da administração pública. Suas sugestões e opiniões
          são fundamentais para definir as prioridades e investimentos que transformarão nossa cidade.
        </p>

        <div className="mx-auto mb-12 grid max-w-5xl grid-cols-1 gap-6 md:grid-cols-3">
          <article className="rounded-xl bg-white/10 p-6 text-center backdrop-blur-sm">
            <MessageCircle className="mx-auto mb-4 h-8 w-8 text-white" aria-hidden="true" />
            <h3 className="mb-2 font-semibold text-white">Sua Opinião Conta</h3>
            <p className="text-sm text-blue-100">
              Participe das decisões que afetam diretamente sua comunidade
            </p>
          </article>
          <article className="rounded-xl bg-white/10 p-6 text-center backdrop-blur-sm">
            <HandHeart className="mx-auto mb-4 h-8 w-8 text-white" aria-hidden="true" />
            <h3 className="mb-2 font-semibold text-white">Transparência Total</h3>
            <p className="text-sm text-blue-100">
              Acompanhe como os recursos públicos são aplicados na cidade
            </p>
          </article>
          <article className="rounded-xl bg-white/10 p-6 text-center backdrop-blur-sm">
            <Building className="mx-auto mb-4 h-8 w-8 text-white" aria-hidden="true" />
            <h3 className="mb-2 font-semibold text-white">Cidade Melhor</h3>
            <p className="text-sm text-blue-100">
              Juntos construímos uma Espinosa/MG mais próspera
            </p>
          </article>
        </div>

        <a
          href="/pesquisa"
          className="inline-flex min-h-12 items-center justify-center gap-3 rounded-full border-2 border-white/20 bg-white px-8 py-3 text-lg font-bold text-blue-600 shadow-xl transition duration-300 hover:scale-105 hover:bg-blue-50"
        >
          <Vote className="h-6 w-6" aria-hidden="true" />
          Participar Agora
          <ArrowRight className="h-6 w-6" aria-hidden="true" />
        </a>

        <p className="mx-auto mt-6 max-w-2xl text-sm text-blue-100">
          A participação é gratuita e aberta a todos os cidadãos. Faça sua voz ser ouvida e contribua
          para o desenvolvimento da nossa cidade!
        </p>
      </div>
    </section>
  );
}
