import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowDown, ArrowUp, Check, ChevronDown, ChevronRight, ExternalLink, Eye, FilePlus2, FolderPlus, LoaderCircle, Pencil, Plus, RefreshCw, Save, Trash2 } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { menuDocumentSchema, menuIconNames, internalMenuPages, orderedMenuChildren, type MenuDocument, type MenuNode } from "@shared/siteMenus";
import { menuIconMap } from "@/lib/siteMenuIcons";

const MENU_KEY = ["/api/admin/site-menus"];
type EditorValues = Omit<MenuNode, "order"> & { order?: number };
const blankNode = (kind: MenuNode["kind"], parentId: string | null): EditorValues => ({
  id: "", parentId, label: "", description: "", href: kind === "group" ? "" : "/", external: false,
  newTab: false, icon: "None", kind, enabled: true,
});
const textInput = "h-10 rounded-lg border-slate-300 bg-white focus-visible:ring-[#0B663C]";

function IconPreview({ name, size = 17 }: { name: MenuNode["icon"]; size?: number }) {
  const Icon = menuIconMap[name];
  return Icon ? <Icon size={size} aria-hidden="true" /> : <span className="text-xs text-slate-400">—</span>;
}

function nodeChildren(nodes: MenuNode[], id: string) { return orderedMenuChildren(nodes, id); }
function descendants(nodes: MenuNode[], id: string): Set<string> {
  const result = new Set<string>();
  const visit = (parent: string) => nodes.filter(node => node.parentId === parent).forEach(node => {
    result.add(node.id);
    visit(node.id);
  });
  visit(id);
  return result;
}
function normalizeOrder(items: MenuNode[], parentId: string | null): MenuNode[] {
  const siblings = orderedMenuChildren(items, parentId);
  const positions = new Map(siblings.map((node, index) => [node.id, index]));
  return items.map(node => node.parentId === parentId ? { ...node, order: positions.get(node.id) ?? node.order } : node);
}

export default function SiteMenuSettings() {
  const queryClient = useQueryClient();
  const query = useQuery<MenuDocument>({
    queryKey: MENU_KEY,
    queryFn: async () => menuDocumentSchema.parse(await apiRequest<MenuDocument>("/api/admin/site-menus")),
    staleTime: 0,
    retry: false,
  });
  const [draft, setDraft] = useState<MenuDocument | null>(null);
  const [baseRevision, setBaseRevision] = useState<number | null>(null);
  const [editor, setEditor] = useState<EditorValues | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MenuNode | null>(null);
  const [conflict, setConflict] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [validationError, setValidationError] = useState("");

  useEffect(() => {
    if (query.data && !draft && !query.isError) {
      setDraft({ revision: query.data.revision, items: query.data.items });
      setBaseRevision(query.data.revision);
    }
  }, [query.data, query.isError, draft]);

  const isDirty = useMemo(() => {
    if (!draft || baseRevision === null || !query.data) return false;
    return JSON.stringify(draft.items) !== JSON.stringify(query.data.items) || draft.revision !== baseRevision;
  }, [draft, baseRevision, query.data]);
  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (!isDirty) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, [isDirty]);
  useEffect(() => {
    const guardNavigation = (event: MouseEvent) => {
      if (!isDirty || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(target instanceof HTMLAnchorElement)) return;
      const destination = new URL(target.href, window.location.href);
      if (destination.origin !== window.location.origin || destination.pathname === window.location.pathname) return;
      if (!window.confirm("Há alterações de menu não salvas. Deseja sair desta página e descartá-las?")) {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
      }
    };
    document.addEventListener("click", guardNavigation, true);
    return () => document.removeEventListener("click", guardNavigation, true);
  }, [isDirty]);

  const mutateItems = (transform: (items: MenuNode[]) => MenuNode[]) => {
    setDraft(current => current ? { ...current, items: transform(current.items) } : current);
    setValidationError("");
  };
  const optionsForParent = (node: EditorValues) => {
    const current = draft?.items ?? [];
    const blocked = node.id ? descendants(current, node.id) : new Set<string>();
    return current.filter(candidate => {
      if (blocked.has(candidate.id) || candidate.id === node.id) return false;
      if (node.kind === "link") return candidate.kind === "submenu" || candidate.kind === "group";
      if (node.kind === "group") return candidate.kind === "mega";
      if (node.kind === "submenu" || node.kind === "mega") return false;
      return false;
    });
  };
  const allowedKinds = (parentId: string | null): MenuNode["kind"][] => {
    if (!parentId) return ["link", "submenu", "mega"];
    const parent = draft?.items.find(item => item.id === parentId);
    if (parent?.kind === "submenu" || parent?.kind === "group") return ["link"];
    if (parent?.kind === "mega") return ["group"];
    return ["link", "submenu", "mega"];
  };

  const openCreate = (kind: MenuNode["kind"], parentId: string | null) => setEditor(blankNode(kind, parentId));
  const openEdit = (node: MenuNode) => setEditor({ ...node });
  const saveEditor = () => {
    if (!draft || !editor) return;
    const existing = draft.items.find(node => node.id === editor.id);
    const id = editor.id.trim() || `menu-${Math.random().toString(36).slice(2, 9)}`;
    const siblings = orderedMenuChildren(draft.items.filter(node => node.id !== existing?.id), editor.parentId);
    const candidate = { ...editor, id, order: existing?.parentId === editor.parentId ? existing.order : siblings.length } as MenuNode;
    const items = existing ? draft.items.map(node => node.id === existing.id ? candidate : node) : [...draft.items, candidate];
    const checked = menuDocumentSchema.safeParse({ ...draft, items });
    if (!checked.success) {
      setValidationError(checked.error.issues[0]?.message || "Revise os campos do menu.");
      return;
    }
    setDraft({ ...draft, items: normalizeOrder(items, editor.parentId) });
    setEditor(null);
    setValidationError("");
  };
  const moveNode = (node: MenuNode, direction: -1 | 1) => mutateItems(items => {
    const siblings = orderedMenuChildren(items, node.parentId);
    const from = siblings.findIndex(item => item.id === node.id);
    const to = from + direction;
    if (to < 0 || to >= siblings.length) return items;
    const moved = [...siblings];
    [moved[from], moved[to]] = [moved[to], moved[from]];
    const orderMap = new Map(moved.map((item, index) => [item.id, index]));
    return items.map(item => orderMap.has(item.id) ? { ...item, order: orderMap.get(item.id)! } : item);
  });
  const deleteNode = () => {
    if (!draft || !deleteTarget) return;
    const remove = new Set([deleteTarget.id, ...Array.from(descendants(draft.items, deleteTarget.id))]);
    mutateItems(items => normalizeOrder(items.filter(item => !remove.has(item.id)), deleteTarget.parentId));
    setDeleteTarget(null);
  };
  const saveDocument = async () => {
    if (!draft || baseRevision === null) return;
    const submittedItems = draft.items;
    const submittedRevision = baseRevision;
    const checked = menuDocumentSchema.safeParse({ revision: submittedRevision, items: submittedItems });
    if (!checked.success) {
      setValidationError(checked.error.issues[0]?.message || "Há erros na estrutura dos menus.");
      return;
    }
    setSaving(true);
    setSaveError("");
    try {
      const response = await apiRequest("PUT", "/api/admin/site-menus", checked.data);
      const saved = menuDocumentSchema.parse(await (response as Response).json());
      setDraft(current => {
        if (!current || JSON.stringify(current.items) === JSON.stringify(submittedItems)) return saved;
        return { ...current, revision: saved.revision };
      });
      setBaseRevision(saved.revision);
      queryClient.setQueryData(MENU_KEY, saved);
      queryClient.invalidateQueries({ queryKey: ["/api/public/site-menus"] });
      setConflict(false);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Não foi possível salvar o menu.";
      if (message.startsWith("409") || message.includes("409:")) setConflict(true);
      else setSaveError(message);
    } finally { setSaving(false); }
  };
  const reloadDocument = async () => {
    if (isDirty && !window.confirm("Descartar todas as alterações locais e carregar a versão atual do servidor?")) return;
    const result = await query.refetch();
    if (result.isError || !result.data) {
      setSaveError("Não foi possível recarregar os menus. Seu rascunho foi preservado.");
      return;
    }
    setDraft(structuredClone(result.data));
    setBaseRevision(result.data.revision);
    setConflict(false);
    setSaveError("");
    setValidationError("");
  };

  const renderTree = (parentId: string | null, depth = 0) => orderedMenuChildren(draft?.items ?? [], parentId).map((node, index, siblings) => {
    const children = nodeChildren(draft?.items ?? [], node.id);
    const Icon = menuIconMap[node.icon];
    const typeLabel = { link: "Link", submenu: "Submenu", mega: "Megamenu", group: "Categoria" }[node.kind];
    return <div key={node.id} className="space-y-2">
      <article className="group flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-3 shadow-sm transition-colors hover:border-emerald-200" style={{ marginLeft: depth ? 18 : 0 }}>
        {children.length > 0 ? <button type="button" onClick={() => setExpanded(state => ({ ...state, [node.id]: state[node.id] === false }))} aria-label={`${expanded[node.id] === false ? "Expandir" : "Recolher"} ${node.label}`} className="rounded p-1 text-slate-500 hover:bg-slate-100">{expanded[node.id] === false ? <ChevronRight size={17} /> : <ChevronDown size={17} />}</button> : <span className="w-7" />}
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-[#0B663C]">{Icon ? <Icon size={18} /> : <span className="text-xs text-slate-400">—</span>}</span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="truncate font-semibold text-slate-800">{node.label}</span>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">{typeLabel}</span>
            {!node.enabled && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">Desativado</span>}
            {node.external && <ExternalLink size={13} className="text-slate-400" aria-label="Link externo" />}
          </div>
          <p className="mt-0.5 truncate text-xs text-slate-500">{node.href || (children.length ? `${children.length} itens` : "Sem destino")}{node.description ? ` · ${node.description}` : ""}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button variant="ghost" size="icon" aria-label="Mover para cima" disabled={index === 0} onClick={() => moveNode(node, -1)}><ArrowUp size={16} /></Button>
          <Button variant="ghost" size="icon" aria-label="Mover para baixo" disabled={index === siblings.length - 1} onClick={() => moveNode(node, 1)}><ArrowDown size={16} /></Button>
          {(node.kind === "submenu" || node.kind === "mega" || node.kind === "group") && <Button variant="ghost" size="icon" aria-label={`Adicionar item em ${node.label}`} onClick={() => openCreate(node.kind === "mega" ? "group" : "link", node.id)}><FolderPlus size={16} /></Button>}
          <Button variant="ghost" size="icon" aria-label={`Editar ${node.label}`} onClick={() => openEdit(node)}><Pencil size={16} /></Button>
          <Button variant="ghost" size="icon" aria-label={`Excluir ${node.label}`} className="text-rose-700 hover:bg-rose-50 hover:text-rose-800" onClick={() => setDeleteTarget(node)}><Trash2 size={16} /></Button>
        </div>
      </article>
      {children.length > 0 && expanded[node.id] !== false && <div className="space-y-2 border-l border-slate-200 pl-2">{renderTree(node.id, depth + 1)}</div>}
    </div>;
  });

  if (query.isLoading) return <main className="mx-auto max-w-7xl space-y-5"><div className="h-8 w-56 animate-pulse rounded bg-slate-200" /><div className="h-28 animate-pulse rounded-2xl bg-slate-100" /><div className="h-72 animate-pulse rounded-2xl bg-slate-100" /></main>;
  if (query.isError && !draft) return <main className="mx-auto max-w-4xl"><Card className="border-amber-200"><CardContent className="flex flex-col items-center p-10 text-center"><AlertTriangle className="mb-3 h-8 w-8 text-amber-700" /><h1 className="text-xl font-bold text-slate-900">Não foi possível carregar os menus</h1><p className="mt-2 max-w-lg text-sm text-slate-600">A configuração não foi alterada. Verifique sua conexão e tente novamente.</p><Button className="mt-5 bg-[#0B663C] hover:bg-[#095531]" onClick={() => query.refetch()}><RefreshCw className="mr-2 h-4 w-4" /> Tentar novamente</Button></CardContent></Card></main>;
  if (!draft) return null;

  return <main className="mx-auto max-w-7xl space-y-6 pb-12">
    <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div><p className="mb-2 text-sm font-semibold text-[#0B663C]">Configurações · Navegação pública</p><h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Menus do site</h1><p className="mt-2 max-w-2xl text-sm text-slate-600">Organize os links que aparecem no portal público da Câmara Municipal de Urânia.</p></div>
      <div className="flex items-center gap-2">
        {isDirty && <span className="mr-1 text-xs font-medium text-amber-800">Alterações não salvas</span>}
        <Button onClick={saveDocument} disabled={!isDirty || saving} className="bg-[#0B663C] hover:bg-[#095531]">{saving ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}Salvar alterações</Button>
      </div>
    </header>
    {conflict && <section role="alert" className="flex flex-col justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 sm:flex-row sm:items-center"><div><p className="font-semibold text-amber-950">O menu foi atualizado por outra pessoa</p><p className="mt-1 text-sm text-amber-900">Seu rascunho continua preservado. Recarregue somente após confirmar que deseja descartar estas alterações.</p></div><Button variant="outline" className="shrink-0 border-amber-400 bg-white text-amber-950 hover:bg-amber-100" onClick={reloadDocument}><RefreshCw className="mr-2 h-4 w-4" />Recarregar versão atual</Button></section>}
    {saveError && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900">{saveError}</div>}
    {validationError && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900">{validationError}</div>}
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(300px,.8fr)]">
      <Card className="border-slate-200 shadow-sm">
        <CardContent className="p-4 sm:p-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="text-lg font-semibold text-slate-900">Estrutura da navegação</h2><p className="mt-1 text-xs text-slate-500">Os botões de seta movem itens entre seus pares.</p></div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => openCreate("link", null)}><Plus className="mr-1.5 h-4 w-4" />Link</Button>
              <Button size="sm" variant="outline" onClick={() => openCreate("submenu", null)}><FilePlus2 className="mr-1.5 h-4 w-4" />Submenu</Button>
              <Button size="sm" variant="outline" onClick={() => openCreate("mega", null)}><FolderPlus className="mr-1.5 h-4 w-4" />Megamenu</Button>
            </div>
          </div>
          {draft.items.filter(node => node.parentId === null).length === 0 ? <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center"><p className="font-medium text-slate-800">Ainda não há itens no menu</p><p className="mt-1 text-sm text-slate-500">Adicione um link, submenu ou megamenu para começar.</p></div> : <div className="space-y-2">{renderTree(null)}</div>}
        </CardContent>
      </Card>
      <Card className="h-fit border-slate-200 shadow-sm">
        <CardContent className="p-5 sm:p-6">
          <div className="mb-4 flex items-center gap-2"><Eye className="h-5 w-5 text-[#0B663C]" /><h2 className="text-lg font-semibold text-slate-900">Prévia da hierarquia</h2></div>
          <p className="mb-4 text-xs leading-5 text-slate-500">Visão resumida dos itens ativos, na ordem em que serão exibidos.</p>
          <div className="space-y-3">{orderedMenuChildren(draft.items, null).filter(item => item.enabled).map(root => {
            const RootIcon = menuIconMap[root.icon];
            return <div key={root.id} className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">{RootIcon ? <RootIcon className="h-4 w-4 text-[#0B663C]" /> : <span className="w-4" />}{root.label}{root.external && <ExternalLink className="h-3 w-3 text-slate-400" />}</div>
              {nodeChildren(draft.items, root.id).filter(child => child.enabled).map(child => <div key={child.id} className="ml-5 mt-2 border-l border-emerald-200 pl-3">
                <p className="text-xs font-medium text-slate-700">{child.label}</p>
                {nodeChildren(draft.items, child.id).filter(grandchild => grandchild.enabled).map(grandchild => <div key={grandchild.id} className="ml-3 mt-1.5 text-xs text-slate-500">· {grandchild.label}</div>)}
              </div>)}
            </div>;
          })}</div>
          <div className="mt-5 border-t border-slate-200 pt-4 text-xs text-slate-500">Versão atual: <span className="font-mono text-slate-700">{draft.revision}</span> · {draft.items.length} itens configurados</div>
        </CardContent>
      </Card>
    </div>

    <Dialog open={!!editor} onOpenChange={open => { if (!open) { setEditor(null); setValidationError(""); } }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader><DialogTitle>{editor?.id ? "Editar item do menu" : "Adicionar item ao menu"}</DialogTitle><DialogDescription>Defina o rótulo, destino e comportamento deste item.</DialogDescription></DialogHeader>
        {validationError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{validationError}</p>}
        {editor && <div className="space-y-4 py-2">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2"><Label htmlFor="menu-label">Rótulo</Label><Input id="menu-label" className={textInput} maxLength={100} value={editor.label} onChange={event => setEditor({ ...editor, label: event.target.value })} placeholder="Ex.: Transparência" /></div>
            <div className="space-y-2"><Label htmlFor="menu-kind">Tipo de item</Label><select id="menu-kind" className={`${textInput} w-full px-3`} value={editor.kind} onChange={event => setEditor({ ...editor, kind: event.target.value as MenuNode["kind"] })}>{allowedKinds(editor.parentId).map(kind => <option key={kind} value={kind}>{({ link: "Link", submenu: "Submenu", mega: "Megamenu", group: "Categoria" })[kind]}</option>)}</select></div>
          </div>
          <div className="space-y-2"><Label htmlFor="menu-parent">Menu superior</Label><select id="menu-parent" className={`${textInput} w-full px-3`} value={editor.parentId ?? ""} onChange={event => setEditor({ ...editor, parentId: event.target.value || null })}><option value="">Nível principal</option>{optionsForParent(editor).map(parent => <option key={parent.id} value={parent.id}>{parent.label} · {parent.kind}</option>)}</select><p className="text-xs text-slate-500">Links podem ficar no nível principal, em submenus ou em categorias.</p></div>
          {editor.kind !== "group" && <>
            <div className="space-y-2"><Label htmlFor="menu-href">Endereço de destino</Label><div className="flex flex-col gap-2 sm:flex-row"><Input id="menu-href" className={`${textInput} flex-1`} value={editor.href} onChange={event => setEditor({ ...editor, href: event.target.value })} placeholder={editor.external ? "https://exemplo.gov.br" : "/transparencia"} /><select aria-label="Escolher página interna" className={`${textInput} w-full px-3 sm:w-52`} value="" onChange={event => { if (event.target.value) setEditor({ ...editor, href: event.target.value, external: false }); }}><option value="">Páginas internas…</option>{internalMenuPages.map(([href, label]) => <option key={href} value={href}>{label} · {href}</option>)}</select></div><p className="text-xs text-slate-500">Informe uma URL HTTP/HTTPS para links externos ou um caminho iniciado por / para páginas internas.</p></div>
          </>}
          <div className="space-y-2"><Label htmlFor="menu-description">Descrição (opcional)</Label><Textarea id="menu-description" maxLength={250} rows={2} value={editor.description} onChange={event => setEditor({ ...editor, description: event.target.value })} placeholder="Uma frase breve para orientar o visitante." /></div>
          <div className="space-y-2"><Label htmlFor="menu-icon">Ícone</Label><select id="menu-icon" className={`${textInput} w-full px-3`} value={editor.icon} onChange={event => setEditor({ ...editor, icon: event.target.value as MenuNode["icon"] })}>{menuIconNames.map(name => <option key={name} value={name}>{name === "None" ? "Sem ícone" : name}</option>)}</select><div className="flex items-center gap-2 text-xs text-slate-500"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-[#0B663C]"><IconPreview name={editor.icon} size={19} /></span>Prévia do ícone selecionado</div></div>
          <div className="flex flex-wrap gap-x-6 gap-y-3 border-t border-slate-200 pt-4">
            <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={editor.enabled} onChange={event => setEditor({ ...editor, enabled: event.target.checked })} className="h-4 w-4 accent-[#0B663C]" />Item ativo</label>
            {editor.kind !== "group" && <><label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={editor.external} onChange={event => setEditor({ ...editor, external: event.target.checked })} className="h-4 w-4 accent-[#0B663C]" />Link externo</label><label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={editor.newTab} onChange={event => setEditor({ ...editor, newTab: event.target.checked })} className="h-4 w-4 accent-[#0B663C]" />Abrir em nova aba</label></>}
          </div>
          {validationError && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">{validationError}</p>}
        </div>}
        <DialogFooter><Button variant="outline" onClick={() => setEditor(null)}>Cancelar</Button><Button className="bg-[#0B663C] hover:bg-[#095531]" onClick={saveEditor}><Check className="mr-2 h-4 w-4" />Aplicar item</Button></DialogFooter>
      </DialogContent>
    </Dialog>
    <Dialog open={!!deleteTarget} onOpenChange={open => !open && setDeleteTarget(null)}>
      <DialogContent className="sm:max-w-md"><DialogHeader><DialogTitle>Excluir “{deleteTarget?.label}”?</DialogTitle><DialogDescription>Esta ação também removerá {deleteTarget ? descendants(draft.items, deleteTarget.id).size : 0} item(ns) abaixo dele. O menu só será alterado no portal após salvar.</DialogDescription></DialogHeader><div className="flex items-start gap-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-950"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />A exclusão é em cascata para manter a hierarquia válida.</div><DialogFooter><Button variant="outline" onClick={() => setDeleteTarget(null)}>Cancelar</Button><Button variant="destructive" onClick={deleteNode}><Trash2 className="mr-2 h-4 w-4" />Excluir itens</Button></DialogFooter></DialogContent>
    </Dialog>
  </main>;
}
