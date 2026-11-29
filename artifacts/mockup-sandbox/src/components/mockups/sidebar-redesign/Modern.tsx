import "./_group.css";
import {
  Archive,
  Building,
  Calendar,
  ChevronDown,
  ClipboardCheck,
  ClipboardList,
  FileCheck2,
  FileText,
  Gavel,
  Home,
  Image,
  Landmark,
  LogOut,
  MessageSquareText,
  Mic,
  Monitor,
  MonitorCog,
  Settings,
  Shield,
  Star,
  UserCheck,
  Users,
  Users2,
  UsersRound,
  Vote,
} from "lucide-react";
import { useEffect, useState } from "react";

const sessionChildren = [
  { name: "Gestão de pautas", href: "/gestao-sessoes/pautas", icon: ClipboardCheck },
  { name: "Gestão de presença", href: "/gestao-sessoes/presenca", icon: UsersRound },
  { name: "Mesa diretora", href: "/gestao-sessoes/mesa-diretora", icon: MonitorCog },
  { name: "Painel do vereador", href: "/gestao-sessoes/painel-vereador", icon: Vote },
  { name: "Painel público do plenário", href: "/gestao-sessoes/painel-publico", icon: Monitor },
  { name: "Resultados e transparência", href: "/gestao-sessoes/resultados", icon: FileCheck2 },
  { name: "Central de Comando", href: "/gestao-sessoes/central-comando", icon: MonitorCog },
  { name: "Gestão de Oradores", href: "/gestao-sessoes/oradores", icon: Mic },
  { name: "Votação Eletrônica", href: "/gestao-sessoes/votacao-eletronica", icon: Vote },
  { name: "Atas e Relatórios", href: "/gestao-sessoes/atas-relatorios", icon: FileText },
];

const navigationGroups = [
  {
    id: "legislativo",
    name: "Processo legislativo",
    items: [
      { name: "Gestão de Sessões", href: "/gestao-sessoes", icon: Calendar, children: sessionChildren },
      { name: "Eventos", href: "/events", icon: Calendar },
      { name: "Atividades", href: "/activities", icon: FileText },
      { name: "Documentos", href: "/documents", icon: Archive },
      { name: "Emendas Impositivas", href: "/emendas", icon: Landmark },
    ],
  },
  {
    id: "servicos",
    name: "Atendimento ao cidadão",
    items: [
      { name: "Ouvidoria & e-SIC", href: "/ouvidoria-esic", icon: MessageSquareText },
      { name: "Avaliações", href: "/service-ratings", icon: Star },
      { name: "Formulários", href: "/formularios", icon: ClipboardList },
    ],
  },
  {
    id: "portal",
    name: "Conteúdo do portal",
    items: [
      { name: "Imagens", href: "/images", icon: Image },
      { name: "Notícias", href: "/news", icon: FileText },
    ],
  },
  {
    id: "institucional",
    name: "Gestão institucional",
    items: [
      { name: "Licitações", href: "/procurement", icon: ClipboardList },
      { name: "Comissões", href: "/committees", icon: Building },
      { name: "Vereadores", href: "/councilors", icon: UserCheck },
      { name: "Mesa Diretora", href: "/boards", icon: Users2 },
      { name: "Legislatura", href: "/legislatures", icon: Gavel },
    ],
  },
  {
    id: "administracao",
    name: "Administração",
    items: [
      { name: "Usuários", href: "/users", icon: Users },
      { name: "Configurações", href: "/settings", icon: Settings },
      { name: "Sistema de Backup", href: "/backup", icon: Shield },
    ],
  },
];

function matchesPath(location: string, href: string) {
  if (href === "/dashboard" && location === "/") return true;
  return location === href || location.startsWith(`${href}/`);
}

function groupForPath(location: string) {
  return navigationGroups.find(group => group.items.some(item => matchesPath(location, item.href)))?.id;
}

const fixtureLocation = "/gestao-sessoes/atas-relatorios";
const user = { name: "Mariana Oliveira", email: "mariana@camaraurania.sp.gov.br" };

export function Modern() {
  // Local fixture stubs for the production router, auth, and confirmed admin access.
  const location = fixtureLocation;
  const [openGroups, setOpenGroups] = useState<string[]>(() => {
    const activeGroup = groupForPath(location);
    return activeGroup ? [activeGroup] : [];
  });
  const [sessionMenuOpen, setSessionMenuOpen] = useState(() => matchesPath(location, "/gestao-sessoes"));
  const [profileOpen, setProfileOpen] = useState(false);

  useEffect(() => {
    const activeGroup = groupForPath(location);
    if (activeGroup) {
      setOpenGroups(groups => groups.includes(activeGroup) ? groups : [...groups, activeGroup]);
    }
    setSessionMenuOpen(matchesPath(location, "/gestao-sessoes"));
  }, [location]);

  const getInitials = (name: string) =>
    name ? name.split(" ").map(part => part[0]).join("").toUpperCase() : "U";

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#fbfcfd] text-slate-800">
      <div className="flex flex-shrink-0 items-center gap-3 border-b border-slate-200/80 bg-white px-5 py-4">
        <img src="/__mockup/images/sidebar-urania.png" alt="Câmara Municipal de Urânia" className="h-12 w-24 shrink-0 object-contain" />
        <p className="min-w-0 text-xs font-semibold leading-5 text-[#173c4a]">Sistema<br />Legislativo</p>
      </div>

      <nav aria-label="Navegação principal" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-4 pt-4">
        <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.17em] text-slate-400">Espaço de trabalho</p>
        <a
          href="/dashboard"
          aria-current={matchesPath(location, "/dashboard") ? "page" : undefined}
          className={`mb-4 flex min-h-10 items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2c7568] focus-visible:ring-offset-2 ${
            matchesPath(location, "/dashboard")
              ? "bg-[#e8f1ec] text-[#174d43]"
              : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          }`}
        >
          <Home className="h-[18px] w-[18px] shrink-0 text-current" />
          <span>Dashboard</span>
        </a>

        <div className="space-y-3">
          {navigationGroups.map(group => {
            const expanded = openGroups.includes(group.id);
            const controlsId = `sidebar-group-${group.id}`;
            return (
              <section key={group.id} aria-label={group.name}>
                <button
                  type="button"
                  aria-expanded={expanded}
                  aria-controls={controlsId}
                  onClick={() => setOpenGroups(groups => expanded ? groups.filter(id => id !== group.id) : [...groups, group.id])}
                  className="group flex min-h-9 w-full items-center justify-between rounded-md px-3 text-left text-[10px] font-semibold uppercase tracking-[0.15em] text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2c7568] focus-visible:ring-offset-2"
                >
                  <span>{group.name}</span>
                  <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-200 ${expanded ? "rotate-180" : ""}`} />
                </button>
                <div id={controlsId} hidden={!expanded} className="mt-1 space-y-0.5">
                  {group.items.map(item => {
                    const isActive = matchesPath(location, item.href);
                    const children = "children" in item ? item.children : undefined;
                    const hasChildren = !!children;
                    const activeChild = !!children && children.some(child => matchesPath(location, child.href));
                    return (
                      <div key={item.href}>
                        <div className="flex items-stretch">
                          <a
                            href={item.href}
                            aria-current={isActive && (!hasChildren || location === item.href) ? "page" : undefined}
                            className={`flex min-h-10 min-w-0 flex-1 items-center gap-3 rounded-lg px-3 py-2 text-[13px] leading-5 transition-colors focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2c7568] focus-visible:ring-offset-2 ${
                              isActive || activeChild
                                ? "bg-[#e8f1ec] font-semibold text-[#174d43]"
                                : "font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                            }`}
                          >
                            <item.icon className="h-[17px] w-[17px] shrink-0 text-current opacity-80" />
                            <span className="min-w-0 break-words">{item.name}</span>
                          </a>
                          {hasChildren && (
                            <button
                              type="button"
                              aria-label={`${sessionMenuOpen ? "Recolher" : "Expandir"} submódulos de ${item.name}`}
                              aria-expanded={sessionMenuOpen}
                              aria-controls="sidebar-session-routes"
                              onClick={() => setSessionMenuOpen(open => !open)}
                              className="ml-1 flex w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2c7568] focus-visible:ring-offset-2"
                            >
                              <ChevronDown className={`h-4 w-4 transition-transform duration-200 ${sessionMenuOpen ? "rotate-180" : ""}`} />
                            </button>
                          )}
                        </div>
                        {hasChildren && sessionMenuOpen && (
                          <div id="sidebar-session-routes" className="ml-[21px] mt-1 space-y-0.5 border-l border-[#cbd9d2] pl-2">
                            {children.map(child => {
                              const childActive = matchesPath(location, child.href);
                              return (
                                <a
                                  key={child.href}
                                  href={child.href}
                                  aria-current={childActive ? "page" : undefined}
                                  className={`flex min-h-9 items-start gap-2.5 rounded-md px-2.5 py-2 text-[12px] leading-[1.35] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2c7568] focus-visible:ring-offset-1 ${
                                    childActive ? "bg-[#e8f1ec] font-semibold text-[#174d43]" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                                  }`}
                                >
                                  <child.icon className="mt-px h-4 w-4 shrink-0 text-current opacity-75" />
                                  <span className="min-w-0 break-words">{child.name}</span>
                                </a>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      </nav>

      <div className="flex-shrink-0 border-t border-slate-200/90 bg-[#f5f8f6] p-3">
        <button
          type="button"
          aria-expanded={profileOpen}
          onClick={() => setProfileOpen(open => !open)}
          className="flex w-full min-w-0 items-center rounded-lg border border-slate-200 bg-white p-2.5 text-left transition-colors hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2c7568] focus-visible:ring-offset-2"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#d9e6df] bg-[#e8f1ec] text-xs font-semibold text-[#174d43]">
            {getInitials(user.name)}
          </span>
          <span className="ml-2.5 min-w-0 flex-1 text-left">
            <span className="block truncate text-[12px] font-semibold text-slate-800">{user.name}</span>
            <span className="mt-0.5 block truncate text-[10px] text-slate-500">Acesso ao sistema</span>
          </span>
          <ChevronDown className="ml-2 h-4 w-4 shrink-0 text-slate-400" />
        </button>
        {profileOpen && (
          <div className="mt-2 rounded-lg border border-slate-200 bg-white p-3">
            <p className="block truncate text-sm font-medium">{user.name}</p>
            <p className="mt-0.5 block truncate text-xs text-slate-500">{user.email}</p>
            <button type="button" className="mt-3 flex items-center gap-2 rounded-md px-2 py-2 text-sm text-red-700 hover:bg-red-50">
              <LogOut className="h-4 w-4" /><span>Sair</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
