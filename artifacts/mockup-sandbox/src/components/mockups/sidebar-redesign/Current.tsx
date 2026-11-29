import "./_group.css";
import { useState, type ElementType } from "react";
import {
  Archive, Building, Calendar, ChevronDown, ClipboardCheck, ClipboardList,
  FileCheck2, FileText, Gavel, Home, Image, Landmark, LogOut, MessageSquareText,
  Mic, Monitor, MonitorCog, Settings, Shield, Star, UserCheck, Users, Users2,
  UsersRound, Vote,
} from "lucide-react";

// Faithful visual extraction of SafeSidebar. Auth, routing and module access are
// local preview stubs so the original production component can render in isolation.
const user = { name: "Mariana Oliveira", email: "mariana@camaraurania.sp.gov.br" };
type NavigationEntry = { name: string; href: string; icon: ElementType; children?: NavigationEntry[] };
const navigation: NavigationEntry[] = [
  { name: "Dashboard", href: "/dashboard", icon: Home },
  { name: "Gestão de Sessões", href: "/gestao-sessoes", icon: Calendar, children: [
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
  ] },
  { name: "Eventos", href: "/events", icon: Calendar },
  { name: "Atividades", href: "/activities", icon: FileText },
  { name: "Documentos", href: "/documents", icon: Archive },
  { name: "Licitações", href: "/procurement", icon: ClipboardList },
  { name: "Emendas Impositivas", href: "/emendas", icon: Landmark },
  { name: "Ouvidoria & e-SIC", href: "/ouvidoria-esic", icon: MessageSquareText },
  { name: "Avaliações", href: "/service-ratings", icon: Star },
  { name: "Formulários", href: "/formularios", icon: ClipboardList },
  { name: "Imagens", href: "/images", icon: Image },
  { name: "Usuários", href: "/users", icon: Users },
  { name: "Comissões", href: "/committees", icon: Building },
  { name: "Vereadores", href: "/councilors", icon: UserCheck },
  { name: "Mesa Diretora", href: "/boards", icon: Users2 },
  { name: "Legislatura", href: "/legislatures", icon: Gavel },
  { name: "Configurações", href: "/settings", icon: Settings },
  { name: "Noticias", href: "/news", icon: FileText },
  { name: "Sistema de Backup", href: "/backup", icon: Shield },
];

export function Current() {
  const [sessionMenuOpen, setSessionMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const location = "/dashboard";
  const getInitials = (name: string) => name.split(" ").map(part => part[0]).join("").toUpperCase();

  return (
    <div className="flex min-h-screen w-64 flex-col bg-white">
      <div className="flex h-16 flex-shrink-0 items-center border-b border-slate-200 bg-slate-900 px-5 text-white">
        <h1 className="truncate text-base font-semibold tracking-tight">Sistema Legislativo</h1>
      </div>
      <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {navigation.map(item => {
          const isActive = location === item.href || location.startsWith(`${item.href}/`);
          const hasChildren = "children" in item && Array.isArray(item.children);
          return <div key={item.href}>
            <div className="flex items-center">
              <a href={item.href} className={`group flex min-w-0 flex-1 items-center rounded-md px-3 py-2.5 text-sm font-medium transition-colors ${isActive ? "bg-slate-100 text-slate-900" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"}`}>
                <item.icon className="mr-3 h-5 w-5 flex-shrink-0 text-slate-500" />
                <span className="min-w-0 truncate">{item.name}</span>
              </a>
              {hasChildren && <button type="button" aria-label={`${sessionMenuOpen ? "Recolher" : "Expandir"} submódulos de ${item.name}`} aria-expanded={sessionMenuOpen} onClick={() => setSessionMenuOpen(open => !open)} className="mr-1 rounded-md p-1.5 text-slate-500 hover:bg-slate-100">
                <ChevronDown className={`h-4 w-4 transition-transform ${sessionMenuOpen ? "rotate-180" : ""}`} />
              </button>}
            </div>
            {item.href === "/gestao-sessoes" && sessionMenuOpen && <div className="ml-5 mt-1 space-y-1 border-l border-slate-200 pl-2">
              {item.children?.map(child => {
                const childActive = location === child.href || location.startsWith(`${child.href}/`);
                return <a key={child.href} href={child.href} className={`flex min-w-0 items-center rounded-md px-2 py-2 text-xs font-medium ${childActive ? "bg-slate-100 text-slate-900" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"}`}>
                  <child.icon className="mr-2 h-4 w-4 flex-shrink-0 text-slate-500" /><span className="min-w-0 truncate">{child.name}</span>
                </a>;
              })}
            </div>}
          </div>;
        })}
      </nav>
      <div className="flex-shrink-0 border-t border-slate-200 bg-slate-50/70 p-3 sm:p-4">
        <button type="button" onClick={() => setProfileOpen(open => !open)} className="flex w-full min-w-0 items-center rounded-lg border border-slate-200 bg-white p-2.5 text-left hover:bg-slate-100">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-primary/20 bg-primary text-sm font-semibold text-primary-foreground">{getInitials(user.name)}</span>
          <span className="ml-3 min-w-0 flex-1 truncate text-sm font-medium text-slate-700">{user.name}</span>
        </button>
        {profileOpen && <div className="mt-2 rounded-lg border border-slate-200 bg-white p-3 text-sm">
          <p className="font-medium">{user.name}</p><p className="truncate text-xs text-slate-500">{user.email}</p>
          <button type="button" className="mt-3 flex items-center gap-2 text-red-600"><LogOut className="h-4 w-4" /> Sair</button>
        </div>}
      </div>
    </div>
  );
}
