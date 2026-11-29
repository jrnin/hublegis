import { Link, useLocation } from "wouter";
import {
  ArrowLeft,
  ArrowRight,
  ClipboardCheck,
  ClipboardList,
  FileCheck2,
  FileText,
  Mic,
  Monitor,
  MonitorCog,
  Settings2,
  UsersRound,
  Vote,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { moduleForPage } from "@shared/moduleAccess";
import { useModuleAccess } from "@/hooks/useModuleAccess";
import SessionAgendaManager from "./SessionAgendaManager";
import CouncilorSessionPanel from "./CouncilorSessionPanel";
import SessionCommandCenter from "./SessionCommandCenter";
import SessionReports from "./SessionReports";
import SessionAttendanceManager from "./SessionAttendanceManager";
import SessionSpeakerManager from "./SessionSpeakerManager";
import ElectronicVotingManager from "./ElectronicVotingManager";

const sessionModules = [
  {
    key: "pautas",
    title: "Gestão de pautas",
    description: "Preparação das matérias da sessão",
    icon: ClipboardCheck,
  },
  {
    key: "presenca",
    title: "Gestão de presença",
    description: "Registro de presença e quórum",
    icon: UsersRound,
  },
  {
    key: "mesa-diretora",
    title: "Mesa diretora",
    description: "Comando e condução da sessão",
    icon: MonitorCog,
  },
  {
    key: "painel-vereador",
    title: "Painel do vereador",
    description: "Consulta de matérias e registro de votos",
    icon: Vote,
  },
  {
    key: "painel-publico",
    title: "Painel público do plenário",
    description: "Exibição em tempo real no telão",
    icon: Monitor,
  },
  {
    key: "resultados",
    title: "Resultados e transparência",
    description: "Apuração, relatórios e histórico",
    icon: FileCheck2,
  },
  {
    key: "central-comando",
    title: "Central de Comando",
    description: "Coordenação e acompanhamento da sessão",
    icon: MonitorCog,
  },
  {
    key: "oradores",
    title: "Gestão de Oradores",
    description: "Organização das inscrições e falas",
    icon: Mic,
  },
  {
    key: "votacao-eletronica",
    title: "Votação Eletrônica",
    description: "Registro e acompanhamento das votações",
    icon: Vote,
  },
  {
    key: "atas-relatorios",
    title: "Atas e Relatórios",
    description: "Consulta e organização de atas e relatórios",
    icon: FileText,
  },
] as const;

function SessionModuleCard({
  module,
}: {
  module: (typeof sessionModules)[number];
}) {
  const Icon = module.icon;

  return (
    <Link href={`/gestao-sessoes/${module.key}`}>
      <a className="group block h-full rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2">
        <Card className="h-full border-slate-200 bg-white shadow-sm transition duration-200 group-hover:-translate-y-0.5 group-hover:border-blue-200 group-hover:shadow-md">
          <CardContent className="flex min-h-28 items-center gap-4 p-5">
            <span className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-lg border border-blue-100 bg-blue-50 text-blue-700 transition-colors group-hover:bg-blue-100">
              <Icon className="h-6 w-6" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-base font-semibold text-slate-900">
                {module.title}
              </span>
              <span className="mt-1 block text-sm leading-5 text-slate-600">
                {module.description}
              </span>
            </span>
            <ArrowRight className="h-4 w-4 flex-shrink-0 text-slate-400 transition-transform group-hover:translate-x-1 group-hover:text-blue-700" aria-hidden="true" />
          </CardContent>
        </Card>
      </a>
    </Link>
  );
}

export default function SessionManagement() {
  const [location] = useLocation();
  const moduleAccess = useModuleAccess();
  const selectedKey = location.split("/").filter(Boolean)[1];
  const selectedModule = sessionModules.find((item) => item.key === selectedKey);
  const visibleSessionModules = sessionModules.filter((module) => {
    if (moduleAccess.data?.role === "admin") return true;
    const accessModule = moduleForPage(`/gestao-sessoes/${module.key}`);
    return !!accessModule && !!moduleAccess.data?.modules.includes(accessModule);
  });

  if (selectedModule?.key === "pautas") {
    return <SessionAgendaManager />;
  }
  if (selectedModule?.key === "presenca") {
    return <SessionAttendanceManager />;
  }
  if (selectedModule?.key === "painel-vereador") {
    return <CouncilorSessionPanel />;
  }
  if (selectedModule?.key === "central-comando") {
    return <SessionCommandCenter />;
  }
  if (selectedModule?.key === "oradores") {
    return <SessionSpeakerManager />;
  }
  if (selectedModule?.key === "atas-relatorios") {
    return <SessionReports />;
  }
  if (selectedModule?.key === "votacao-eletronica") {
    return <ElectronicVotingManager />;
  }

  if (selectedModule) {
    const Icon = selectedModule.icon;

    return (
      <section className="space-y-6 pb-10" aria-labelledby="session-module-title">
        <Link href="/gestao-sessoes">
          <a className="inline-flex items-center gap-2 rounded-md text-sm font-semibold text-blue-700 transition-colors hover:text-blue-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Gestão de Sessões
          </a>
        </Link>
        <Card className="overflow-hidden border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 bg-slate-50/70 px-5 py-4 sm:px-7">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-blue-700">
              <Settings2 className="h-4 w-4" aria-hidden="true" />
              Módulo de sessões
            </p>
          </div>
          <CardContent className="flex items-start gap-4 p-5 sm:gap-5 sm:p-8">
            <span className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-lg border border-blue-100 bg-blue-50 text-blue-700">
              <Icon className="h-6 w-6" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h1 id="session-module-title" className="text-2xl font-bold tracking-tight text-slate-900">
                {selectedModule.title}
              </h1>
              <p className="mt-2 text-sm leading-6 text-slate-600">{selectedModule.description}</p>
              <p className="mt-6 rounded-lg border border-slate-200 bg-slate-50 px-4 py-4 text-sm leading-6 text-slate-600 sm:px-5">
                Este submódulo está preparado. As funcionalidades serão definidas
                quando a especificação for adicionada.
              </p>
            </div>
          </CardContent>
        </Card>
      </section>
    );
  }

  return (
    <section className="space-y-6 pb-10" aria-labelledby="session-management-title">
      <header className="border-b border-slate-200 pb-5">
        <p className="mb-2 flex items-center gap-2 text-sm font-medium text-blue-700">
          <Settings2 className="h-4 w-4" aria-hidden="true" />
          Administração do sistema
        </p>
        <h1 id="session-management-title" className="text-2xl font-bold tracking-tight text-slate-900">
          Gestão de Sessões
        </h1>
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
          <span className="hidden rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600 sm:inline-flex">
            {visibleSessionModules.length} áreas
          </span>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {visibleSessionModules.map((module) => (
            <SessionModuleCard key={module.key} module={module} />
          ))}
        </div>
      </section>
    </section>
  );
}
