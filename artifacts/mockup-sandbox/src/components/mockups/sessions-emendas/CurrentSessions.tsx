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

export function CurrentSessions() {
  return (
    <main className="min-h-screen bg-slate-50 p-6 font-sans text-slate-900 sm:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <header>
          <p className="text-sm font-medium uppercase tracking-wide text-emerald-800">Módulo</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Gestão de Sessões</h1>
          <p className="mt-2 max-w-3xl text-sm text-slate-600">
            Acesse os submódulos de preparação, condução e acompanhamento das sessões legislativas.
          </p>
        </header>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {sessionModules.map(([title, description, Icon]) => (
            <div key={title} className="group flex min-h-28 items-center gap-4 rounded-xl border border-slate-200 bg-white p-5">
              <span className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800">
                <Icon className="h-6 w-6" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-base font-semibold text-slate-900">{title}</span>
                <span className="mt-1 block text-sm text-slate-600">{description}</span>
              </span>
              <ArrowRight className="h-4 w-4 flex-shrink-0 text-slate-400" aria-hidden="true" />
            </div>
          ))}
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <a className="inline-flex items-center gap-2 text-sm font-medium text-slate-600">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Tela inicial do submódulo
          </a>
        </div>
      </div>
    </main>
  );
}
