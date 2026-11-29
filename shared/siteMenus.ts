import { z } from "zod";

export const menuIconNames = ["None", "Home", "Users", "Building", "FileText", "Calendar", "Phone", "Shield", "ClipboardList", "BarChart3", "HelpCircle", "DollarSign", "Eye", "Archive", "Lightbulb", "Scale", "ScrollText", "BookOpen", "ExternalLink", "Edit3", "FileEdit", "Gavel", "Folder", "Link2", "MessageSquareText"] as const;
export const internalMenuPages = [
  ["/", "Início"], ["/vereadores", "Vereadores"], ["/mesa-diretora", "Mesa Diretora"],
  ["/comissoes", "Comissões"], ["/atividades", "Atividades Legislativas"], ["/documentos", "Documentos"],
  ["/sessoes", "Sessões"], ["/eventos", "Eventos"], ["/noticias", "Notícias"],
  ["/transparencia", "Transparência"], ["/licitacoes", "Licitações"], ["/contratos", "Contratos"],
  ["/ouvidoria", "Ouvidoria"], ["/contato", "Contato"], ["/public/formularios", "Formulários"],
  ["/mapa-do-site", "Mapa do site"],
] as const;

export const menuNodeSchema = z.object({
  id: z.string().min(1).max(80).regex(/^[a-zA-Z0-9_-]+$/),
  parentId: z.string().max(80).nullable(),
  label: z.string().trim().min(1).max(100),
  description: z.string().trim().max(250).default(""),
  href: z.string().trim().max(2000).default(""),
  external: z.boolean().default(false),
  newTab: z.boolean().default(false),
  icon: z.enum(menuIconNames).default("None"),
  kind: z.enum(["link", "submenu", "mega", "group"]),
  order: z.number().int().min(0).max(10000),
  enabled: z.boolean().default(true),
});
export type MenuNode = z.infer<typeof menuNodeSchema>;
export const menuDocumentSchema = z.object({
  revision: z.number().int().min(0),
  items: z.array(menuNodeSchema).max(200),
}).superRefine(({ items }, ctx) => {
  const ids = new Set<string>();
  const labels = new Set<string>();
  const byId = new Map(items.map(item => [item.id, item]));
  for (const item of items) {
    const fail = (message: string) => ctx.addIssue({ code: "custom", message });
    if (ids.has(item.id)) fail("Existem identificadores duplicados.");
    ids.add(item.id);
    const siblingLabel = JSON.stringify([item.parentId, item.label.toLocaleLowerCase("pt-BR")]);
    if (labels.has(siblingLabel)) fail("Itens do mesmo menu devem ter rótulos diferentes.");
    labels.add(siblingLabel);
    const parent = item.parentId ? byId.get(item.parentId) : undefined;
    if (item.parentId && !parent) fail("O menu superior não existe.");
    if (item.parentId === item.id) fail("Um item não pode ser seu próprio menu superior.");
    if (!item.parentId && item.kind === "group") fail("Categorias devem pertencer a um megamenu.");
    if (parent && !(
      (parent.kind === "submenu" && item.kind === "link") ||
      (parent.kind === "mega" && item.kind === "group") ||
      (parent.kind === "group" && item.kind === "link")
    )) fail("Hierarquia inválida: use links em submenus e categorias com links em megamenus.");
    let cursor: MenuNode | undefined = item;
    const seen = new Set<string>();
    while (cursor) {
      if (seen.has(cursor.id)) { fail("A hierarquia dos menus contém um ciclo."); break; }
      seen.add(cursor.id);
      cursor = cursor.parentId ? byId.get(cursor.parentId) : undefined;
    }
    if (item.kind !== "group" && item.href) {
      if (/[\u0000-\u0020\\]/.test(item.href)) fail("O link contém caracteres inválidos; codifique espaços como %20.");
      if (item.external) {
        try {
          const url = new URL(item.href);
          if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) fail("Use um link externo HTTP ou HTTPS válido.");
        } catch { fail("Use um link externo HTTP ou HTTPS válido."); }
      } else if (!item.href.startsWith("/") || item.href.startsWith("//")) fail("Uma página interna deve começar com /.");
    }
    if (item.kind === "link" && !item.href) fail("Informe o destino do link.");
  }
});
export type MenuDocument = z.infer<typeof menuDocumentSchema>;
export function orderedMenuChildren(items: MenuNode[], parentId: string | null) {
  return items.filter(item => item.parentId === parentId).sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
}
export function publicMenuItems(items: MenuNode[]) {
  const visible = new Set<string>();
  const visit = (parent: string | null) => {
    for (const item of orderedMenuChildren(items, parent)) if (item.enabled) {
      visible.add(item.id);
      visit(item.id);
    }
  };
  visit(null);
  return items.filter(item => visible.has(item.id));
}
