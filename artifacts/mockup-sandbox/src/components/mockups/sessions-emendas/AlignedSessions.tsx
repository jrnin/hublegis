import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ClipboardCheck,
  FileCheck2,
  FileText,
  Mic,
  Monitor,
  MonitorCog,
  UsersRound,
  Vote,
  Settings2,
} from "lucide-react";
import "./_group.css";

const sessionModules = [
  ["Gestão de pautas", "Preparação das matérias da sessão", ClipboardCheck],
  ["Gestão de presença", "Registro de presença e quórum", UsersRound],
  ["Mesa diretora", "Comando e condução da sessão", MonitorCog],
  ["Painel do vereador", "Consulta de matérias e registro de votos", Vote],
  ["Painel público do plenário", "Exibição em tempo real no telão", Monitor],
  ["Resultados e transparência", "Apuração, relatórios e histórico", FileCheck2],
  ["Central de Comando", "Coordenação e acompanhamento da sessão", MonitorCog],
  ["Gestão de Oradores", "Organização das inscrições e falas", Mic],
  ["Votação Eletrônica", "Registro e acompanhamento das votações", Vote],
  ["Atas e Relatórios", "Consulta e organização de atas e relatórios", FileText],
] as const;

export function AlignedSessions() {
  const [selectedModule, setSelectedModule] = useState<(typeof sessionModules)[number] | null>(null);

  if (selectedModule) {
    const Icon = selectedModule[2];
    return (
      <main className="min-h-[100dvh] bg-slate-50/80 px-4 py-6 text-slate-900 sm:px-7 sm:py-8">
        <div className="mx-auto w-full max-w-7xl space-y-6">
          <button
            type="button"
            onClick={() => setSelectedModule(null)}
            className="inline-flex items-center gap-2 rounded-md text-sm font-semibold text-blue-700 transition-colors hover:text-blue-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Gestão de Sessões
          </button>
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm" aria-labelledby="session-module-title">
            <div className="border-b border-slate-100 bg-slate-50/70 px-5 py-4 sm:px-7">
              <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-blue-700">
                <Settings2 className="h-4 w-4" aria-hidden="true" /> Módulo de sessões
              </p>
            </div>
            <div className="flex items-start gap-4 p-5 sm:gap-5 sm:p-8">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-blue-100 bg-blue-50 text-blue-700">
                <Icon className="h-6 w-6" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h1 id="session-module-title" className="text-2xl font-bold tracking-tight text-slate-900">
                  {selectedModule[0]}
                </h1>
                <p className="mt-2 text-sm leading-6 text-slate-600">{selectedModule[1]}</p>
                <div className="mt-6 rounded-lg border border-slate-200 bg-slate-50 px-4 py-4 text-sm leading-6 text-slate-600 sm:px-5">
                  Este submódulo está preparado. As funcionalidades serão definidas quando a especificação for adicionada.
                </div>
              </div>
            </div>
          </section>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-[100dvh] bg-slate-50/80 px-4 py-6 text-slate-900 sm:px-7 sm:py-8">
      <div className="mx-auto w-full max-w-7xl space-y-6">
        <header className="border-b border-slate-200 pb-5">
          <p className="mb-2 flex items-center gap-2 text-sm font-medium text-blue-700">
            <Settings2 className="h-4 w-4" aria-hidden="true" /> Administração do sistema
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Gestão de Sessões</h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
            Acesse os submódulos de preparação, condução e acompanhamento das sessões legislativas.
          </p>
        </header>

        <section aria-label="Submódulos de Gestão de Sessões">
          <div className="mb-4 flex items-end justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Submódulos</h2>
              <p className="mt-1 text-sm text-slate-500">Selecione uma área para continuar.</p>
            </div>
            <span className="hidden rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600 sm:inline-flex">10 áreas</span>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {sessionModules.map(([title, description, Icon], index) => (
              <button
                key={title}
                type="button"
                onClick={() => setSelectedModule(sessionModules[index])}
                className="group flex min-h-[112px] items-center gap-4 rounded-xl border border-slate-200 bg-white p-5 text-left shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2"
              >
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-blue-100 bg-blue-50 text-blue-700 transition-colors group-hover:bg-blue-100">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-semibold text-slate-900">{title}</span>
                  <span className="mt-1 block text-sm leading-5 text-slate-600">{description}</span>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-1 group-hover:text-blue-700" aria-hidden="true" />
              </button>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
