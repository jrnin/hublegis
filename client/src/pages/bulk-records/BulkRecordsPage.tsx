import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import {
  bulkActivitySchema,
  bulkDocumentSchema,
  bulkLimits,
  type BulkModule,
  type BulkRecord,
  type BulkSuggestions,
} from "@shared/bulkRecords";
import type { ActivityDocumentSetting, LegislativeActivity } from "@shared/schema";
import { comparePortugueseAlphabetically } from "@shared/activityDocumentOptions";
import { queryClient } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ArrowLeft, Check, FileText, Loader2, Plus, ScanSearch, UploadCloud } from "lucide-react";
import BulkRecordEditor, { type BulkEntry, type Councilor, type DocumentOption, type EventOption } from "./BulkRecordEditor";

type CreatedRecord = { id: number; number: number; fileName: string };

const id = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;
const initialValues = (module: BulkModule): Record<string, unknown> => ({
  number: undefined, date: "", type: "", description: "", status: "", exercicio: "",
  eventId: undefined,
  ...(module === "activity"
    ? { authorIds: [], regimeTramitacao: "", approvalType: "" }
    : { category: "", authorType: "", activityId: undefined, parentDocumentId: undefined }),
});

function asOptions(data: unknown, key?: string): any[] {
  if (Array.isArray(data)) return data;
  if (key && data && typeof data === "object" && Array.isArray((data as any)[key])) return (data as any)[key];
  return [];
}

function errorMessage(payload: unknown, fallback: string) {
  if (typeof payload === "string" && payload.trim()) return payload;
  if (payload && typeof payload === "object") {
    const body = payload as Record<string, any>;
    const details = [body.message, body.error, body.details].filter((item) => typeof item === "string");
    if (Array.isArray(body.issues)) {
      details.push(...body.issues.map((issue: any) => {
        const index = typeof issue.index === "number" ? `Arquivo ${issue.index + 1}: ` : "";
        return `${index}${issue.message ?? issue.error ?? JSON.stringify(issue)}`;
      }));
    }
    return details.join("\n") || fallback;
  }
  return fallback;
}

export default function BulkRecordsPage({ module }: { module: BulkModule }) {
  const [, navigate] = useLocation();
  const isActivity = module === "activity";
  const listPath = isActivity ? "/activities" : "/documents";
  const [entries, setEntries] = useState<BulkEntry[]>([]);
  const [batchId, setBatchId] = useState(id);
  const [analyzingAll, setAnalyzingAll] = useState(false);
  const [analyzeProgress, setAnalyzeProgress] = useState(0);
  const [saving, setSaving] = useState(false);
  const [uncertainRetry, setUncertainRetry] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [serverError, setServerError] = useState("");
  const [created, setCreated] = useState<CreatedRecord[] | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const { data: settingsResponse, isLoading: settingsLoading, isError: settingsError, refetch: refetchSettings } = useQuery<ActivityDocumentSetting[]>({ queryKey: ["/api/activity-document-settings"] });
  const { data: councilorsResponse } = useQuery<Councilor[]>({ queryKey: ["/api/users"], enabled: isActivity });
  const { data: eventsResponse } = useQuery<EventOption[]>({ queryKey: ["/api/events"] });
  const { data: activitiesResponse } = useQuery<LegislativeActivity[]>({ queryKey: ["/api/activities"], enabled: !isActivity });
  const { data: documentsResponse } = useQuery<unknown>({ queryKey: ["/api/documents"], enabled: !isActivity });

  const settings = Array.isArray(settingsResponse) ? settingsResponse : [];
  const choices = (type: string) => settings
    .filter((item) => item.module === module && item.settingType === type)
    .map((item) => item.value)
    .sort(type === "type" ? comparePortugueseAlphabetically : undefined);
  const types = choices("type");
  const categories = choices("category");
  const statuses = choices("status");
  const exercises = choices("exercise");
  const councilors = asOptions(councilorsResponse).filter((user) => user.role === "councilor" || user.role === "executive") as Councilor[];
  const events = asOptions(eventsResponse) as EventOption[];
  const activities = asOptions(activitiesResponse) as LegislativeActivity[];
  const documents = asOptions(documentsResponse, "documents") as DocumentOption[];
  const totalBytes = useMemo(() => entries.reduce((sum, entry) => sum + entry.file.size, 0), [entries]);
  const locked = saving || uncertainRetry || !!created;
  const analyzing = analyzingAll || entries.some((entry) => entry.analyzing);

  useEffect(() => {
    if (!saving) return;
    const preventClose = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", preventClose);
    return () => window.removeEventListener("beforeunload", preventClose);
  }, [saving]);

  const updateEntry = (key: string, update: Partial<BulkEntry>) => setEntries((current) => current.map((entry) => entry.key === key ? { ...entry, ...update } : entry));
  const changeValue = (key: string, field: string, value: unknown) => setEntries((current) => current.map((entry) => entry.key === key
    ? { ...entry, values: { ...entry.values, [field]: value }, errors: [] } : entry));

  const addFiles = (fileList: FileList | null) => {
    if (!fileList) return;
    const accepted: BulkEntry[] = [];
    const problems: string[] = [];
    const present = new Set(entries.map((entry) => `${entry.file.name}:${entry.file.size}:${entry.file.lastModified}`));
    for (const file of Array.from(fileList)) {
      const signature = `${file.name}:${file.size}:${file.lastModified}`;
      if (entries.length + accepted.length >= bulkLimits.files) { problems.push(`O limite é de ${bulkLimits.files} arquivos.`); break; }
      if (file.size > bulkLimits.fileBytes) { problems.push(`${file.name}: excede o limite individual de ${Math.floor(bulkLimits.fileBytes / (1024 * 1024))} MB.`); continue; }
      if (totalBytes + accepted.reduce((sum, entry) => sum + entry.file.size, 0) + file.size > bulkLimits.totalBytes) { problems.push(`${file.name}: ultrapassa o limite total de ${Math.floor(bulkLimits.totalBytes / (1024 * 1024))} MB.`); continue; }
      if (present.has(signature)) { problems.push(`${file.name}: arquivo já está selecionado.`); continue; }
      present.add(signature);
      accepted.push({ key: id(), file, values: initialValues(module), errors: [] });
    }
    if (accepted.length) setEntries((current) => [...current, ...accepted]);
    if (problems.length) setServerError(problems.join("\n"));
  };

  const analyzeOne = async (entry: BulkEntry) => {
    updateEntry(entry.key, { analyzing: true, analysisError: undefined });
    const formData = new FormData();
    formData.append("file", entry.file);
    try {
      const response = await fetch(`/api/bulk-records/${module}/analyze`, { method: "POST", body: formData, credentials: "include" });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(errorMessage(body, "Não foi possível analisar este arquivo."));
      const result = body as BulkSuggestions;
      const suggestions = result.suggestions ?? {};
      setEntries((current) => current.map((item) => {
        if (item.key !== entry.key) return item;
        const values = { ...item.values };
        if (!String(values.type ?? "").trim() && suggestions.type) values.type = suggestions.type;
        if (!String(values.date ?? "").trim() && suggestions.date) values.date = suggestions.date;
        if (values.number == null && suggestions.number != null) values.number = suggestions.number;
        if (!String(values.exercicio ?? "").trim() && suggestions.exercicio) values.exercicio = suggestions.exercicio;
        return { ...item, values, analysis: result, analysisError: undefined, analyzing: false };
      }));
    } catch (error) {
      updateEntry(entry.key, { analyzing: false, analysisError: error instanceof Error ? error.message : "Falha na análise." });
    }
  };

  const analyzeAll = async () => {
    setAnalyzingAll(true);
    setAnalyzeProgress(0);
    for (let i = 0; i < entries.length; i += 1) {
      const current = entries[i];
      await analyzeOne(current);
      setAnalyzeProgress(i + 1);
    }
    setAnalyzingAll(false);
  };

  const validateEntries = () => {
    const schema = isActivity ? bulkActivitySchema : bulkDocumentSchema;
    const next = entries.map((entry) => {
      const result = schema.safeParse(entry.values);
      return { ...entry, errors: result.success ? [] : result.error.issues.map((issue) => `${issue.path.length ? `${issue.path.join(".")}: ` : ""}${issue.message}`) };
    });
    setEntries(next);
    return next.every((entry) => entry.errors.length === 0);
  };

  const records: BulkRecord[] = useMemo(() => entries.map((entry) => {
    const values = { ...entry.values };
    Object.keys(values).forEach((key) => { if (values[key] === undefined) delete values[key]; });
    return values as BulkRecord;
  }), [entries]);

  const submitBatch = async () => {
    if (saving || analyzing) return;
    setSaving(true);
    setServerError("");
    setConfirmOpen(false);
    setUncertainRetry(false);
    const body = new FormData();
    body.append("batchId", batchId);
    body.append("records", JSON.stringify(records));
    entries.forEach((entry) => body.append("files", entry.file));
    try {
      const response = await fetch(`/api/bulk-records/${module}`, { method: "POST", body, credentials: "include" });
      const raw = await response.text();
      let payload: unknown = {};
      try { payload = raw ? JSON.parse(raw) : {}; } catch { payload = { message: raw }; }
      if (!response.ok) {
        const detail = errorMessage(payload, `Falha ao cadastrar o lote (HTTP ${response.status}).`);
        setServerError(detail);
        // A 4xx response is a confirmed rejection and can be corrected safely.
        // A server/network failure may have completed the atomic batch despite the lost response.
        setUncertainRetry(response.status >= 500);
        return;
      }
      const result = payload as { created: CreatedRecord[]; reused: boolean };
      setCreated(result.created ?? []);
      setUncertainRetry(false);
      await queryClient.invalidateQueries({ queryKey: [`/api${listPath}`] });
    } catch (error) {
      setServerError(error instanceof Error ? `${error.message}\nO resultado pode ser incerto. Tente novamente sem alterar o lote; a mesma chave idempotente será reutilizada.` : "Falha de rede. O resultado pode ser incerto.");
      setUncertainRetry(true);
    } finally {
      setSaving(false);
    }
  };

  const validateAndConfirm = () => {
    if (saving || analyzing) return;
    setServerError("");
    if (!entries.length) { setServerError("Adicione pelo menos um arquivo antes de salvar."); return; }
    if (validateEntries()) setConfirmOpen(true);
  };

  const [commonValues, setCommonValues] = useState<Record<string, unknown>>({ type: "", category: "", date: "", status: "", exercicio: "" });
  const [applyFields, setApplyFields] = useState<string[]>([]);
  const [overwriteCommon, setOverwriteCommon] = useState(false);
  const applyCommon = () => {
    setEntries((current) => current.map((entry) => {
      const values = { ...entry.values };
      applyFields.forEach((field) => {
        const value = commonValues[field];
        if (value !== "" && (overwriteCommon || values[field] === "" || values[field] == null)) values[field] = value;
      });
      return { ...entry, values, errors: [] };
    }));
  };

  const startNewBatch = () => {
    setEntries([]);
    setCreated(null);
    setServerError("");
    setUncertainRetry(false);
    setBatchId(id());
    setCommonValues({ type: "", category: "", date: "", status: "", exercicio: "" });
    setApplyFields([]);
  };

  return <main className="container mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:py-9">
    <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
      <div>
        <Button variant="ghost" className="-ml-3 mb-2" onClick={() => navigate(listPath)} disabled={locked}>
          <ArrowLeft className="mr-2 h-4 w-4" /> Voltar para {isActivity ? "atividades" : "documentos"}
        </Button>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Cadastro em massa</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">{isActivity ? "Atividades legislativas" : "Documentos legislativos"}</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">Selecione arquivos, revise os dados de cada registro e envie o lote de uma só vez.</p>
      </div>
      <div className="flex items-center gap-2 rounded-lg border bg-card px-4 py-3 text-sm">
        <span className="font-mono text-lg font-semibold text-primary">{entries.length.toString().padStart(2, "0")}</span>
        <span className="text-muted-foreground">de {bulkLimits.files} arquivos · {(totalBytes / 1024 / 1024).toFixed(1)} / {Math.floor(bulkLimits.totalBytes / (1024 * 1024))} MB</span>
      </div>
    </div>

    {created ? <Card className="border-emerald-300">
      <CardHeader>
        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-100 text-emerald-800"><Check className="h-5 w-5" /></div>
        <CardTitle className="pt-2">Lote cadastrado</CardTitle>
        <CardDescription>{created.length} registro(s) criado(s). Os arquivos ficam públicos, como nos cadastros individuais.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <ul className="divide-y rounded-md border">
          {created.map((record) => <li key={`${record.id}-${record.fileName}`} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
            <span className="min-w-0 break-all">{record.fileName} <span className="text-muted-foreground">· nº {record.number}</span></span>
            <Button variant="outline" size="sm" onClick={() => navigate(`${listPath}/${record.id}`)}>Abrir cadastro</Button>
          </li>)}
        </ul>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => navigate(listPath)}>Voltar à lista</Button>
          <Button variant="outline" onClick={startNewBatch}>Iniciar novo lote</Button>
        </div>
      </CardContent>
    </Card> : <>
      {serverError && <Alert variant="destructive" className="mb-5">
        <AlertTitle>{uncertainRetry ? "Envio não confirmado" : "Verifique antes de continuar"}</AlertTitle>
        <AlertDescription className="whitespace-pre-line">{serverError}</AlertDescription>
      </Alert>}
      {uncertainRetry && <Alert className="mb-5">
        <AlertTitle>Proteção contra duplicidade</AlertTitle>
        <AlertDescription>O lote está bloqueado para edição e mantém a mesma chave de envio. Repetir a tentativa com a mesma chave evita duplicar registros se o servidor já concluiu o primeiro envio.</AlertDescription>
      </Alert>}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">1. Arquivos do lote</CardTitle>
              <CardDescription>Até {bulkLimits.files} arquivos, {Math.floor(bulkLimits.fileBytes / (1024 * 1024))} MB por arquivo e {Math.floor(bulkLimits.totalBytes / (1024 * 1024))} MB no total. Leitura automática é opcional.</CardDescription>
            </CardHeader>
            <CardContent>
              <input ref={inputRef} type="file" multiple accept=".pdf,.doc,.docx,.txt,.png,.jpg,.jpeg" className="sr-only" aria-label="Selecionar arquivos legislativos" disabled={locked} onChange={(event) => { addFiles(event.target.files); event.currentTarget.value = ""; }} />
              <button type="button" className="flex w-full flex-col items-center justify-center rounded-lg border-2 border-dashed border-border bg-muted/20 px-5 py-9 text-center transition-colors hover:border-primary/50 hover:bg-primary/[0.025] disabled:cursor-not-allowed disabled:opacity-60" onClick={() => inputRef.current?.click()} disabled={locked}>
                <UploadCloud className="mb-3 h-8 w-8 text-primary" />
                <span className="font-medium">Escolher arquivos</span>
                <span className="mt-1 text-sm text-muted-foreground">PDF, Word, texto ou imagens PNG/JPG · seleção múltipla</span>
              </button>
              {!entries.length && <div className="py-8 text-center text-sm text-muted-foreground">
                <FileText className="mx-auto mb-2 h-6 w-6 opacity-50" />
                Nenhum arquivo selecionado. Você poderá preencher os campos manualmente.
              </div>}
              {entries.length > 0 && <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-muted-foreground">{entries.length} arquivo(s) preparado(s)</p>
                <Button type="button" variant="outline" size="sm" onClick={analyzeAll} disabled={locked || analyzingAll}>
                  {analyzingAll ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ScanSearch className="mr-2 h-4 w-4" />}
                  {analyzingAll ? `Analisando ${analyzeProgress} de ${entries.length}` : "Analisar arquivos"}
                </Button>
              </div>}
            </CardContent>
          </Card>

          {entries.length > 1 && <Card>
            <CardHeader><CardTitle className="text-lg">2. Campos comuns (opcional)</CardTitle>
              <CardDescription>Escolha os campos a aplicar. Por padrão, dados já preenchidos em cada arquivo são preservados.</CardDescription></CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {(isActivity ? ["type", "date", "status", "exercicio"] as const : ["type", "category", "date", "status", "exercicio"] as const).map((field) => {
                  const labels = { type: "Tipo", category: "Categoria", date: "Data", status: "Situação", exercicio: "Exercício" };
                  const options = field === "type" ? types : field === "category" ? categories : field === "status" ? statuses : field === "exercicio" ? exercises : [];
                  return <div key={field} className="space-y-2">
                    <label className="flex items-center gap-2 text-sm font-medium">
                      <Checkbox checked={applyFields.includes(field)} onCheckedChange={(checked) => setApplyFields((current) => checked ? [...current, field] : current.filter((item) => item !== field))} disabled={locked} />
                      {labels[field]}
                    </label>
                    {field === "date" ? <Input aria-label="Data comum" type="date" value={String(commonValues.date)} onChange={(e) => setCommonValues((current) => ({ ...current, date: e.target.value }))} disabled={locked} />
                      : <Select value={String(commonValues[field])} onValueChange={(value) => setCommonValues((current) => ({ ...current, [field]: value }))} disabled={locked || options.length === 0}>
                        <SelectTrigger aria-label={`${labels[field]} comum`}><SelectValue placeholder={options.length ? `Selecione ${labels[field].toLowerCase()}` : "Sem opções configuradas"} /></SelectTrigger>
                        <SelectContent>{options.map((option) => <SelectItem key={option} value={option}>{option}</SelectItem>)}</SelectContent>
                      </Select>}
                  </div>;
                })}
              </div>
              <label className="flex items-start gap-2 text-sm">
                <Checkbox checked={overwriteCommon} onCheckedChange={(checked) => setOverwriteCommon(checked === true)} disabled={locked} />
                <span>Sobrescrever os campos já preenchidos nos arquivos (escolha explícita).</span>
              </label>
              <Button type="button" variant="secondary" onClick={applyCommon} disabled={locked || applyFields.length === 0}>Aplicar campos selecionados</Button>
            </CardContent>
          </Card>}

          {entries.map((entry, index) => <BulkRecordEditor key={entry.key} module={module} entry={entry} index={index} disabled={locked || analyzingAll}
            types={types} categories={categories} statuses={statuses} exercises={exercises} councilors={councilors} events={events} activities={activities} documents={documents}
            onChange={(key, value) => changeValue(entry.key, key, value)}
            onRemove={() => setEntries((current) => current.filter((item) => item.key !== entry.key))}
            onAnalyze={() => analyzeOne(entry)} />)}
        </div>
        <aside className="space-y-4 lg:sticky lg:top-5 lg:self-start">
          <Card>
            <CardHeader><CardTitle className="text-lg">Resumo do lote</CardTitle><CardDescription>Conferência local antes de cadastrar.</CardDescription></CardHeader>
            <CardContent className="space-y-3">
              <div className="flex justify-between text-sm"><span className="text-muted-foreground">Arquivos</span><span className="font-medium">{entries.length} / {bulkLimits.files}</span></div>
              <div className="flex justify-between text-sm"><span className="text-muted-foreground">Tamanho total</span><span className="font-medium">{(totalBytes / 1024 / 1024).toFixed(1)} MB</span></div>
              <div className="flex justify-between text-sm"><span className="text-muted-foreground">Com análise</span><span className="font-medium">{entries.filter((entry) => !!entry.analysis).length}</span></div>
              <div className="border-t pt-3 text-xs leading-relaxed text-muted-foreground">Os arquivos e cadastros enviados serão públicos. Confirme dados, vínculos e autores antes de concluir.</div>
              {settingsError && <p role="alert" className="text-sm text-destructive">Não foi possível carregar as opções. Continue preenchendo os outros campos e tente carregar as opções novamente antes de salvar.</p>}
              {!settingsLoading && !settingsError && (!types.length || !statuses.length || !exercises.length) && <p className="text-sm text-amber-700">Configure tipo, situação e exercício nas configurações para habilitar um cadastro válido.</p>}
              <Button className="w-full" onClick={validateAndConfirm} disabled={locked || analyzing || !entries.length || settingsLoading || settingsError}>
                {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}
                Revisar e salvar lote
              </Button>
              {uncertainRetry && <Button className="w-full" variant="outline" onClick={submitBatch} disabled={saving || analyzing}>
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Reenviar o mesmo lote
              </Button>}
              {settingsLoading && <p className="text-center text-xs text-muted-foreground">Carregando opções configuradas…</p>}
              {settingsError && <Button type="button" className="w-full" variant="outline" onClick={() => void refetchSettings()}>Tentar carregar opções novamente</Button>}
            </CardContent>
          </Card>
          <Card className="border-primary/15 bg-primary/[0.025]">
            <CardContent className="p-4 text-sm leading-relaxed text-muted-foreground">
              <p className="font-semibold text-foreground">Como funciona</p>
              <ol className="mt-2 list-inside list-decimal space-y-1.5">
                <li>Adicione arquivos e, se quiser, analise um a um ou em sequência.</li>
                <li>Revise e complete os campos obrigatórios de cada registro.</li>
                <li>Confirme o envio único do lote.</li>
              </ol>
            </CardContent>
          </Card>
        </aside>
      </div>
    </>}

    <AlertDialog open={confirmOpen} onOpenChange={(open) => { if (!saving) setConfirmOpen(open); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Salvar todos os registros?</AlertDialogTitle>
          <AlertDialogDescription>Serão enviados {entries.length} arquivo(s) e seus cadastros correspondentes em uma única operação. Os cadastros e arquivos serão públicos como os atuais. Esta ação não poderá ser desfeita por esta tela.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={saving}>Voltar e revisar</AlertDialogCancel>
          <AlertDialogAction onClick={(event) => { event.preventDefault(); void submitBatch(); }} disabled={saving}>
            {saving ? "Salvando…" : "Confirmar cadastro"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    {saving && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-background/80 p-6 backdrop-blur-sm" role="status" aria-live="assertive">
      <div className="max-w-sm rounded-xl border bg-card p-6 text-center shadow-lg">
        <Loader2 className="mx-auto h-8 w-8 animate-spin text-primary" />
        <p className="mt-4 font-semibold">Salvando lote em uma única operação</p>
        <p className="mt-2 text-sm text-muted-foreground">Não edite nem feche esta página até a confirmação do servidor.</p>
      </div>
    </div>}
  </main>;
}
