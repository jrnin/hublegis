export interface PublicBreadcrumb {
  label: string;
  href?: string;
}

interface BreadcrumbRoute {
  pattern: RegExp;
  crumbs: PublicBreadcrumb[];
}

const home: PublicBreadcrumb = { label: "Início", href: "/" };

const routes: BreadcrumbRoute[] = [
  { pattern: /^\/ouvidoria$/, crumbs: [{ label: "Ouvidoria" }] },
  { pattern: /^\/ouvidoria\/nova\/OUVIDORIA$/, crumbs: [{ label: "Ouvidoria", href: "/ouvidoria" }, { label: "Nova manifestação" }] },
  { pattern: /^\/ouvidoria\/nova\/ESIC$/, crumbs: [{ label: "Ouvidoria", href: "/ouvidoria" }, { label: "Solicitar acesso à informação" }] },
  { pattern: /^\/ouvidoria\/consultar$/, crumbs: [{ label: "Ouvidoria", href: "/ouvidoria" }, { label: "Consultar manifestação" }] },
  { pattern: /^\/mapa-do-site$/, crumbs: [{ label: "Mapa do site" }] },
  { pattern: /^\/licitacoes$/, crumbs: [{ label: "Licitações" }] },
  { pattern: /^\/licitacoes\/[^/]+$/, crumbs: [{ label: "Licitações", href: "/licitacoes" }, { label: "Detalhes da licitação" }] },
  { pattern: /^\/emendas-publicas$/, crumbs: [{ label: "Emendas parlamentares" }] },
  { pattern: /^\/emendas-publicas\/[^/]+$/, crumbs: [{ label: "Emendas parlamentares", href: "/emendas-publicas" }, { label: "Detalhes da emenda" }] },
  { pattern: /^\/contratos$/, crumbs: [{ label: "Contratos" }] },
  { pattern: /^\/vereadores$/, crumbs: [{ label: "Vereadores" }] },
  { pattern: /^\/vereadores\/[^/]+$/, crumbs: [{ label: "Vereadores", href: "/public/vereadores" }, { label: "Perfil do vereador" }] },
  { pattern: /^\/documentos$/, crumbs: [{ label: "Documentos" }] },
  { pattern: /^\/documentos\/[^/]+$/, crumbs: [{ label: "Documentos", href: "/public/documentos" }, { label: "Detalhes do documento" }] },
  { pattern: /^\/atividades$/, crumbs: [{ label: "Atividades legislativas" }] },
  { pattern: /^\/atividades\/[^/]+$/, crumbs: [{ label: "Atividades legislativas", href: "/public/atividades" }, { label: "Detalhes da atividade legislativa" }] },
  { pattern: /^\/comissoes$/, crumbs: [{ label: "Comissões" }] },
  { pattern: /^\/comissoes\/[^/]+$/, crumbs: [{ label: "Comissões", href: "/public/comissoes" }, { label: "Detalhes da comissão" }] },
  { pattern: /^\/eventos\/[^/]+$/, crumbs: [{ label: "Sessões", href: "/public/sessoes" }, { label: "Detalhes do evento" }] },
  { pattern: /^\/sessoes$/, crumbs: [{ label: "Sessões" }] },
  { pattern: /^\/noticias$/, crumbs: [{ label: "Notícias" }] },
  { pattern: /^\/noticias\/[^/]+$/, crumbs: [{ label: "Notícias", href: "/public/noticias" }, { label: "Detalhes da notícia" }] },
  { pattern: /^\/contato$/, crumbs: [{ label: "Contato" }] },
  { pattern: /^\/manifestacoes$/, crumbs: [{ label: "Ouvidoria", href: "/ouvidoria" }, { label: "Manifestações" }] },
  { pattern: /^\/mesa-diretora$/, crumbs: [{ label: "Mesa Diretora" }] },
  { pattern: /^\/pesquisa$/, crumbs: [{ label: "Pesquisa" }] },
  { pattern: /^\/formularios$/, crumbs: [{ label: "Formulários" }] },
  { pattern: /^\/formularios\/[^/]+$/, crumbs: [{ label: "Formulários", href: "/public/formularios" }, { label: "Formulário" }] },
];

/**
 * Resolve a public route to a safe, readable breadcrumb trail.
 * Query strings, hashes and redundant/trailing slashes do not affect routing.
 */
export function getPublicBreadcrumbs(pathname: string): PublicBreadcrumb[] {
  const pathOnly = (pathname || "").split(/[?#]/, 1)[0];
  const normalizedPath = `/${pathOnly}`.replace(/\/+/g, "/").replace(/\/$/, "") || "/";
  const routePath = normalizedPath === "/public" || normalizedPath.startsWith("/public/")
    ? normalizedPath.slice("/public".length) || "/"
    : normalizedPath;

  if (routePath === "/") return [];

  const route = routes.find(({ pattern }) => pattern.test(routePath));
  if (!route) return [home, { label: "Página não encontrada" }];
  return [home, ...route.crumbs];
}
