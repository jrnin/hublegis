import { Link, useLocation } from "wouter";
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
  Loader2,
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
import { useAuth } from "@/hooks/useAuth";
import { useModuleAccess } from "@/hooks/useModuleAccess";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { moduleForPage, normalizeSessionPermissions, sessionAccessModules } from "@shared/moduleAccess";

const logoPath = new URL("../../../../attached_assets/logo-camara-urania.png", import.meta.url).href;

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

interface SafeSidebarProps {
  onNavigate?: () => void;
}

export default function SafeSidebar({ onNavigate }: SafeSidebarProps) {
  const [location] = useLocation();
  const { user } = useAuth();
  const moduleAccess = useModuleAccess();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [openGroups, setOpenGroups] = useState<string[]>(() => {
    const activeGroup = groupForPath(location);
    return activeGroup ? [activeGroup] : [];
  });
  const [sessionMenuOpen, setSessionMenuOpen] = useState(() => matchesPath(location, "/gestao-sessoes"));
  const accessConfirmed = moduleAccess.isSuccess && !moduleAccess.isError && !!moduleAccess.data;
  const isAdmin = accessConfirmed && moduleAccess.data.role === "admin";
  const permitted = (href: string) => {
    const module = moduleForPage(href);
    if (!accessConfirmed || isAdmin) return accessConfirmed;
    const modules = normalizeSessionPermissions(moduleAccess.data.modules);
    if (module === "sessions") {
      return modules.includes("sessions") || sessionAccessModules.some(sessionModule => modules.includes(sessionModule.id));
    }
    return !!module && modules.includes(module);
  };

  useEffect(() => {
    const activeGroup = groupForPath(location);
    if (activeGroup) {
      setOpenGroups(groups => groups.includes(activeGroup) ? groups : [...groups, activeGroup]);
    }
    setSessionMenuOpen(matchesPath(location, "/gestao-sessoes"));
  }, [location]);

  const getInitials = (name: string) =>
    name ? name.split(" ").map(part => part[0]).join("").toUpperCase() : "U";

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
      });
    } catch (error) {
      console.warn("Erro no logout do servidor, continuando:", error);
    }
    localStorage.clear();
    sessionStorage.clear();
    document.cookie.split(";").forEach(cookie => {
      const eqPos = cookie.indexOf("=");
      const name = eqPos > -1 ? cookie.substring(0, eqPos).trim() : cookie.trim();
      if (name) {
        document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
        document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; domain=${window.location.hostname}`;
      }
    });
    window.location.href = "/login";
  };

  const dashboardAllowed = permitted("/dashboard");

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#fbfcfd] text-slate-800">
      <div className="flex flex-shrink-0 items-center gap-3 border-b border-slate-200/80 bg-white px-5 py-4">
        <img src={logoPath} alt="Câmara Municipal de Urânia" className="h-12 w-24 shrink-0 object-contain" />
        <p className="min-w-0 text-xs font-semibold leading-5 text-[#173c4a]">Sistema<br />Legislativo</p>
      </div>

      <nav aria-label="Navegação principal" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-4 pt-4">
        <p className="mb-2 px-3 font-sans text-sm font-medium tracking-normal text-slate-500">Espaço de trabalho</p>
        {dashboardAllowed && (
          <Link
            href="/dashboard"
            onClick={onNavigate}
            aria-current={matchesPath(location, "/dashboard") ? "page" : undefined}
            className={`mb-4 flex min-h-10 items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2c7568] focus-visible:ring-offset-2 ${
              matchesPath(location, "/dashboard")
                ? "bg-[#e8f1ec] text-[#174d43]"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            <Home className="h-[18px] w-[18px] shrink-0 text-current" />
            <span>Dashboard</span>
          </Link>
        )}

        {!accessConfirmed && (
          <div className="px-3 py-2" role={moduleAccess.isError ? undefined : "status"} aria-live="polite">
            {moduleAccess.isLoading ? (
              <div aria-label="Carregando permissões" className="space-y-3">
                <div className="h-2 w-28 animate-pulse rounded bg-slate-200" />
                <div className="h-9 animate-pulse rounded-lg bg-slate-100" />
                <div className="h-9 animate-pulse rounded-lg bg-slate-100" />
                <div className="h-2 w-24 animate-pulse rounded bg-slate-200" />
                <div className="h-9 animate-pulse rounded-lg bg-slate-100" />
              </div>
            ) : moduleAccess.isError ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
                <p className="text-xs font-semibold text-amber-950">Módulos indisponíveis</p>
                <p className="mt-1 text-[11px] leading-4 text-amber-900/80">Não foi possível confirmar suas permissões.</p>
                <button
                  type="button"
                  onClick={() => void moduleAccess.refetch()}
                  className="mt-2 rounded px-1 py-1 text-xs font-semibold text-amber-950 underline decoration-amber-700/40 underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2c7568]"
                >
                  Tentar novamente
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-xs text-slate-500">Aguardando confirmação de permissões…</p>
                <div className="h-9 animate-pulse rounded-lg bg-slate-100" />
                <div className="h-9 animate-pulse rounded-lg bg-slate-100" />
              </div>
            )}
          </div>
        )}

        <div className="space-y-3">
          {navigationGroups.map(group => {
            const visibleItems = group.items.filter(item => permitted(item.href));
            if (!visibleItems.length) return null;
            const expanded = openGroups.includes(group.id);
            const controlsId = `sidebar-group-${group.id}`;
            return (
              <section key={group.id} aria-label={group.name}>
                <button
                  type="button"
                  aria-expanded={expanded}
                  aria-controls={controlsId}
                  onClick={() => setOpenGroups(groups => expanded ? groups.filter(id => id !== group.id) : [...groups, group.id])}
                  className="group flex min-h-9 w-full items-center justify-between rounded-md px-3 text-left font-sans text-sm font-medium tracking-normal text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2c7568] focus-visible:ring-offset-2"
                >
                  <span>{group.name}</span>
                  <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-200 ${expanded ? "rotate-180" : ""}`} />
                </button>
                <div id={controlsId} hidden={!expanded} className="mt-1 space-y-0.5">
                  {visibleItems.map(item => {
                    const isActive = matchesPath(location, item.href);
                    const children = "children" in item ? item.children : undefined;
                    const hasChildren = !!children;
                    const activeChild = !!children && children.some(child => matchesPath(location, child.href));
                    return (
                      <div key={item.href}>
                        <div className="flex items-stretch">
                          <Link
                            href={item.href}
                            onClick={onNavigate}
                            aria-current={isActive && (!hasChildren || location === item.href) ? "page" : undefined}
                            className={`flex min-h-10 min-w-0 flex-1 items-center gap-3 rounded-lg px-3 py-2 text-[13px] leading-5 transition-colors focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2c7568] focus-visible:ring-offset-2 ${
                              isActive || activeChild
                                ? "bg-[#e8f1ec] font-semibold text-[#174d43]"
                                : "font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                            }`}
                          >
                            <item.icon className="h-[17px] w-[17px] shrink-0 text-current opacity-80" />
                            <span className="min-w-0 break-words">{item.name}</span>
                          </Link>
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
                            {children.filter(child => permitted(child.href)).map(child => {
                              const childActive = matchesPath(location, child.href);
                              return (
                                <Link
                                  key={child.href}
                                  href={child.href}
                                  onClick={onNavigate}
                                  aria-current={childActive ? "page" : undefined}
                                  className={`flex min-h-9 items-start gap-2.5 rounded-md px-2.5 py-2 text-[12px] leading-[1.35] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2c7568] focus-visible:ring-offset-1 ${
                                    childActive ? "bg-[#e8f1ec] font-semibold text-[#174d43]" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                                  }`}
                                >
                                  <child.icon className="mt-px h-4 w-4 shrink-0 text-current opacity-75" />
                                  <span className="min-w-0 break-words">{child.name}</span>
                                </Link>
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
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" className="flex w-full min-w-0 items-center rounded-lg border border-slate-200 bg-white p-2.5 text-left transition-colors hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2c7568] focus-visible:ring-offset-2">
              <Avatar className="h-9 w-9 shrink-0 border border-[#d9e6df]">
                <AvatarImage src={user?.profileImageUrl || ""} alt={user?.name || "Usuário"} />
                <AvatarFallback className="bg-[#e8f1ec] text-xs font-semibold text-[#174d43]">{user?.name ? getInitials(user.name) : "U"}</AvatarFallback>
              </Avatar>
              <span className="ml-2.5 min-w-0 flex-1 text-left">
                <span className="block truncate text-[12px] font-semibold text-slate-800">{user?.name || "Usuário"}</span>
                <span className="mt-0.5 block truncate text-[10px] text-slate-500">Acesso ao sistema</span>
              </span>
              <ChevronDown className="ml-2 h-4 w-4 shrink-0 text-slate-400" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" side="top" className="w-60 p-2">
            <DropdownMenuLabel className="px-2 py-1.5">
              <span className="block truncate text-sm font-medium">{user?.name || "Usuário"}</span>
              <span className="mt-0.5 block truncate text-xs font-normal text-slate-500">{user?.email}</span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={handleLogout}
              disabled={isLoggingOut}
              className="cursor-pointer rounded-md px-2 py-2 text-red-700 focus:bg-red-50 focus:text-red-800"
            >
              {isLoggingOut ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <LogOut className="mr-2 h-4 w-4" />}
              <span>{isLoggingOut ? "Saindo..." : "Sair"}</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}
