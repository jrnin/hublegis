import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "wouter";
import { ArrowLeft, Check, Pencil, Plus, Save, UserRound, CalendarDays, SlidersHorizontal, ToggleLeft } from "lucide-react";
import { ErrorNotice, PageFrame, PageHeader, inputClass } from "../c1-2-ui/shared";
import {
  emendasRegistrationApi,
  type AuthorOption,
  type CatalogKind,
  type CatalogOption,
  type ExerciseOption,
  type RegistrationReferences,
} from "../registrationApi";

type Tab = "exercises" | "authors" | CatalogKind;
const tabs: Array<{ id: Tab; label: string }> = [
  { id: "exercises", label: "Exercícios" },
  { id: "authors", label: "Parlamentares" },
  { id: "sphere", label: "Esferas" },
  { id: "processing", label: "Órgãos processadores" },
  { id: "situation", label: "Situações" },
];
const emptyOption = { code: "", label: "", sortOrder: 0, isActive: true };

export default function EmendasCatalogSettingsPage() {
  const [tab, setTab] = useState<Tab>("exercises");
  const [references, setReferences] = useState<RegistrationReferences | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [errorTitle, setErrorTitle] = useState("Não foi possível carregar os cadastros");
  const [notice, setNotice] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingYear, setEditingYear] = useState<number | null>(null);
  const [optionForm, setOptionForm] = useState(emptyOption);
  const [exerciseForm, setExerciseForm] = useState({ year: "", label: "", isActive: true });
  const [authorForm, setAuthorForm] = useState({ displayName: "", isActive: true });
  const [linkingCouncilor, setLinkingCouncilor] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  async function load() {
    setLoading(true);
    setLoadFailed(false);
    setError("");
    setErrorTitle("Não foi possível carregar os cadastros");
    try { setReferences(await emendasRegistrationApi.references()); }
    catch (reason) {
      setLoadFailed(true);
      setError(reason instanceof Error ? reason.message : "Falha ao carregar cadastros.");
    }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);

  const catalogItems = useMemo(() => {
    if (!references || (tab !== "sphere" && tab !== "processing" && tab !== "situation")) return [];
    if (tab === "sphere") return references.spheres;
    if (tab === "processing") return references.processingOrganizations;
    return references.situations;
  }, [references, tab]);
  const resetForm = () => {
    setEditingId(null);
    setEditingYear(null);
    setOptionForm(emptyOption);
    setExerciseForm({ year: "", label: "", isActive: true });
    setAuthorForm({ displayName: "", isActive: true });
    setNotice("");
  };

  function editItem(item: CatalogOption | ExerciseOption | AuthorOption) {
    setError("");
    setNotice("");
    if ("sortOrder" in item) {
      setEditingId(item.id);
      setEditingYear(null);
      setOptionForm({ code: item.code, label: item.label, sortOrder: item.sortOrder, isActive: item.isActive });
    } else if ("year" in item) {
      setEditingYear(item.year);
      setEditingId(null);
      setExerciseForm({ year: String(item.year), label: item.label ?? "", isActive: item.isActive });
    } else {
      setEditingId(item.id);
      setEditingYear(null);
      setAuthorForm({ displayName: item.displayName, isActive: item.isActive });
    }
  }

  const submittedExerciseYear = Number(exerciseForm.year);
  const exerciseAlreadyExists = tab === "exercises" &&
    Number.isInteger(submittedExerciseYear) &&
    submittedExerciseYear >= 1900 &&
    references?.exercises.some((item) => item.year === submittedExerciseYear && item.year !== editingYear) === true;

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!references || loading || loadFailed) return;
    setError("");
    setNotice("");
    if (exerciseAlreadyExists) {
      setErrorTitle("Exercício já cadastrado");
      setError(`O exercício ${submittedExerciseYear} já está cadastrado. Selecione o registro existente para editar ou reativar.`);
      return;
    }
    setSaving(true);
    setErrorTitle("Não foi possível salvar o cadastro");
    try {
      if (tab === "exercises") {
        const year = Number(exerciseForm.year);
        if (!Number.isInteger(year) || year < 1900 || year > 2200) throw new Error("Informe um exercício entre 1900 e 2200.");
        if (editingYear !== null) {
          await emendasRegistrationApi.updateExercise(editingYear, { nextYear: year, label: exerciseForm.label, isActive: exerciseForm.isActive });
        } else {
          await emendasRegistrationApi.createExercise(year, exerciseForm.label);
        }
      } else if (tab === "authors") {
        if (!authorForm.displayName.trim()) throw new Error("Informe o nome do parlamentar.");
        if (editingId) await emendasRegistrationApi.updateAuthor(editingId, authorForm);
        else await emendasRegistrationApi.createAuthor(authorForm.displayName.trim());
      } else {
        if (!optionForm.label.trim()) throw new Error("Informe o nome da opção.");
        if (editingId) {
          await emendasRegistrationApi.updateOption(tab, editingId, optionForm);
        } else {
          await emendasRegistrationApi.createOption(tab, optionForm);
        }
      }
      resetForm();
      setNotice("Cadastro salvo.");
      await load();
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "Não foi possível salvar o cadastro.";
      setErrorTitle(message.includes("já está cadastrado") ? "Exercício já cadastrado" : "Não foi possível salvar o cadastro");
      setError(message);
    } finally { setSaving(false); }
  }

  async function toggleItem(item: CatalogOption | ExerciseOption | AuthorOption) {
    setSaving(true);
    setError("");
    setNotice("");
    setErrorTitle("Não foi possível atualizar o cadastro");
    try {
      const isActive = !item.isActive;
      if ("sortOrder" in item) {
        if (tab === "sphere" || tab === "processing" || tab === "situation") {
          await emendasRegistrationApi.updateOption(tab, item.id, { code: item.code, label: item.label, sortOrder: item.sortOrder, isActive });
        }
      } else if ("year" in item) {
        await emendasRegistrationApi.updateExercise(item.year, { nextYear: item.year, label: item.label ?? "", isActive });
      } else {
        await emendasRegistrationApi.updateAuthor(item.id, { displayName: item.displayName, isActive });
      }
      setNotice(isActive ? "Cadastro ativado." : "Cadastro desativado.");
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Não foi possível alterar o cadastro.");
    } finally { setSaving(false); }
  }

  async function linkCouncilor(councilor: { id: string; name: string }) {
    setSaving(true);
    setLinkingCouncilor(councilor.id);
    setError("");
    setNotice("");
    setErrorTitle("Não foi possível vincular o vereador");
    try {
      await emendasRegistrationApi.linkCouncilor(councilor.id);
      setNotice(`${councilor.name} vinculado às opções de parlamentar das emendas.`);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Não foi possível vincular o vereador.");
    } finally {
      setLinkingCouncilor(null);
      setSaving(false);
    }
  }

  const rows: Array<CatalogOption | ExerciseOption | AuthorOption> = !references ? [] :
    tab === "exercises" ? references.exercises :
    tab === "authors" ? references.authors :
    catalogItems;

  return <PageFrame>
    <div className="mb-5"><Link href="/emendas" className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:text-primary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><ArrowLeft size={16} aria-hidden="true" /> Voltar às emendas</Link></div>
    <PageHeader title="Cadastros de emendas" description="Gerencie as opções usadas no formulário. Itens vinculados a emendas são desativados, não apagados, para preservar o histórico." />
    {error && <div className="mb-4"><ErrorNotice title={errorTitle} message={error} /></div>}
    {notice && <p role="status" className="mb-4 rounded-md border border-primary/20 bg-primary/5 px-3 py-2 text-sm text-primary">{notice}</p>}

    <div className="mb-5 flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Tipo de cadastro">
      {tabs.map((item) => <button
        key={item.id}
        type="button"
        role="tab"
        aria-selected={tab === item.id}
        onClick={() => { setTab(item.id); resetForm(); }}
        className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${tab === item.id ? "bg-primary text-primary-foreground" : "border border-input bg-background text-primary hover:bg-accent hover:text-accent-foreground"}`}
      >{item.label}</button>)}
    </div>

    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(300px,0.75fr)]">
      <section className="rounded-xl border border-border bg-card p-4 text-card-foreground shadow-sm sm:p-6">
        <h2 className="mb-4 text-lg font-semibold">{tabs.find((item) => item.id === tab)?.label}</h2>
        {tab === "authors" && !loading && references && <section className="mb-6 rounded-lg border border-border bg-muted/30 p-4">
          <h3 className="font-semibold">Vereadores cadastrados no sistema</h3>
          <p className="mt-1 text-sm text-muted-foreground">Vincule uma conta ativa de vereador às opções de parlamentar das emendas. O vínculo não altera o perfil nem as permissões da conta.</p>
          {references.councilors.length === 0 ? (
            <p className="mt-4 rounded-md border border-dashed border-border p-4 text-sm text-muted-foreground">Nenhum vereador ativo está cadastrado no sistema.</p>
          ) : <ul className="mt-4 divide-y divide-border">
            {references.councilors.map((councilor) => {
              const author = references.authors.find((item) => item.councilorUserId === councilor.id);
              const linked = author?.isActive === true;
              return <li key={councilor.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div>
                  <p className="font-medium">{councilor.name}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{linked ? "Já vinculado" : author ? "Vínculo inativo" : "Ainda não vinculado"}</p>
                </div>
                <button
                  type="button"
                  disabled={saving || linked}
                  onClick={() => void linkCouncilor(councilor)}
                  className={`rounded-md border px-3 py-2 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60 ${linked ? "border-border bg-background text-muted-foreground" : "border-primary bg-primary text-primary-foreground hover:bg-primary/90"}`}
                >
                  {linkingCouncilor === councilor.id ? "Vinculando…" : linked ? "Vinculado" : author ? "Reativar vínculo" : "Vincular"}
                </button>
              </li>;
            })}
          </ul>}
        </section>}
        {loading ? <div className="h-36 animate-pulse rounded-md bg-muted" /> : loadFailed ? (
          <div className="rounded-md border border-dashed border-border p-6 text-center">
            <p className="text-sm text-muted-foreground">Não foi possível carregar os cadastros. Isso não significa que a lista esteja vazia.</p>
            <button type="button" onClick={() => void load()} className="mt-3 rounded-md border border-input px-3 py-2 text-sm font-semibold text-primary hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Tentar carregar novamente</button>
          </div>
        ) : rows.length === 0 ? (
          <p className="rounded-md border border-dashed border-border p-6 text-center text-sm text-muted-foreground">{tab === "authors" ? "Nenhum parlamentar vinculado ou cadastrado ainda." : "Nenhum cadastro encontrado."}</p>
        ) : (
          <ul className="divide-y divide-border">
            {rows.map((item) => {
              const id = "id" in item ? item.id : String(item.year);
              const name = "displayName" in item
                ? item.displayName
                : item.label || ("year" in item ? String(item.year) : "");
              const linkedUserId = "councilorUserId" in item ? item.councilorUserId : null;
              const linkedUserInactive = Boolean(
                linkedUserId && "councilorUserIsActive" in item && item.councilorUserIsActive !== true,
              );
              return <li key={id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div>
                  <p className={`font-medium ${item.isActive ? "text-foreground" : "text-muted-foreground"}`}>{name}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {"year" in item ? `Exercício ${item.year}` : "code" in item ? item.code : linkedUserId ? "Vereador vinculado por conta" : "Cadastro manual"}
                    {linkedUserInactive && " · Conta de vereador inativa"}
                    {!item.isActive && " · Inativo"}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  {!linkedUserId && <button type="button" onClick={() => editItem(item)} className="rounded-md p-2 text-primary hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label={`Editar ${name}`}><Pencil size={16} /></button>}
                  <button type="button" disabled={saving} onClick={() => void toggleItem(item)} className="rounded-md p-2 text-primary hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50" aria-label={`${item.isActive ? "Desativar" : "Ativar"} ${name}`}>
                    {item.isActive ? <ToggleLeft size={18} /> : <Check size={17} />}
                  </button>
                </div>
              </li>;
            })}
          </ul>
        )}
      </section>

      <section className="rounded-xl border border-border bg-card p-4 text-card-foreground shadow-sm sm:p-6">
        <div className="mb-4 flex items-center gap-2">
          {tab === "exercises" ? <CalendarDays size={19} className="text-primary" /> : tab === "authors" ? <UserRound size={19} className="text-primary" /> : <SlidersHorizontal size={19} className="text-primary" />}
          <h2 className="text-lg font-semibold">{editingId || editingYear !== null ? "Editar cadastro" : "Novo cadastro"}</h2>
        </div>
        <form onSubmit={save} className="space-y-4">
          {tab === "exercises" && <>
            <label className="block text-sm font-semibold text-foreground">Exercício
              <input type="number" min="1900" max="2200" required className={`${inputClass} mt-1.5`} value={exerciseForm.year} onChange={(event) => setExerciseForm((current) => ({ ...current, year: event.target.value }))} />
            </label>
            {exerciseAlreadyExists && <p role="status" className="text-sm text-amber-800">O exercício {submittedExerciseYear} já existe. Selecione-o na lista para editar ou reativar.</p>}
            <label className="block text-sm font-semibold text-foreground">Descrição opcional
              <input maxLength={100} className={`${inputClass} mt-1.5`} value={exerciseForm.label} onChange={(event) => setExerciseForm((current) => ({ ...current, label: event.target.value }))} placeholder="Ex.: Exercício 2026" />
            </label>
            {editingYear !== null && <label className="flex items-center gap-2 text-sm text-foreground"><input type="checkbox" checked={exerciseForm.isActive} onChange={(event) => setExerciseForm((current) => ({ ...current, isActive: event.target.checked }))} /> Ativo</label>}
          </>}
          {tab === "authors" && <>
            <label className="block text-sm font-semibold text-foreground">Nome do parlamentar / vereador
              <input maxLength={200} required className={`${inputClass} mt-1.5`} value={authorForm.displayName} onChange={(event) => setAuthorForm((current) => ({ ...current, displayName: event.target.value }))} />
            </label>
            {editingId && <label className="flex items-center gap-2 text-sm text-foreground"><input type="checkbox" checked={authorForm.isActive} onChange={(event) => setAuthorForm((current) => ({ ...current, isActive: event.target.checked }))} /> Ativo</label>}
          </>}
          {(tab === "sphere" || tab === "processing" || tab === "situation") && <>
            <label className="block text-sm font-semibold text-foreground">Nome
              <input maxLength={200} required className={`${inputClass} mt-1.5`} value={optionForm.label} onChange={(event) => setOptionForm((current) => ({ ...current, label: event.target.value }))} placeholder={tab === "sphere" ? "Ex.: Municipal" : tab === "processing" ? "Ex.: Saúde" : "Ex.: Aguardando análise"} />
            </label>
            <label className="block text-sm font-semibold text-foreground">Código opcional
              <input maxLength={100} className={`${inputClass} mt-1.5`} value={optionForm.code} onChange={(event) => setOptionForm((current) => ({ ...current, code: event.target.value }))} placeholder="Gerado a partir do nome se ficar vazio" />
            </label>
            <label className="block text-sm font-semibold text-foreground">Ordem de exibição
              <input type="number" min="0" max="100000" className={`${inputClass} mt-1.5`} value={optionForm.sortOrder} onChange={(event) => setOptionForm((current) => ({ ...current, sortOrder: Number(event.target.value) }))} />
            </label>
            {editingId && <label className="flex items-center gap-2 text-sm text-foreground"><input type="checkbox" checked={optionForm.isActive} onChange={(event) => setOptionForm((current) => ({ ...current, isActive: event.target.checked }))} /> Ativo</label>}
          </>}
          <div className="flex gap-2 pt-2">
            {(editingId || editingYear !== null) && <button type="button" onClick={resetForm} className="rounded-md border border-input bg-background px-3 py-2 text-sm font-semibold text-primary hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Cancelar edição</button>}
            <button type="submit" disabled={saving || loading || !references || loadFailed} className="inline-flex flex-1 items-center justify-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {editingId || editingYear !== null ? <Save size={16} /> : <Plus size={16} />}
              {saving ? "Salvando…" : editingId || editingYear !== null ? "Salvar alterações" : "Adicionar"}
            </button>
          </div>
        </form>
      </section>
    </div>
  </PageFrame>;
}
