import type { ReactNode } from "react";
import type { Event, LegislativeActivity } from "@shared/schema";
import type { BulkModule, BulkSuggestions } from "@shared/bulkRecords";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { FileText, Loader2, ScanSearch, Trash2 } from "lucide-react";

export type BulkEntry = {
  key: string;
  file: File;
  values: Record<string, unknown>;
  analysis?: BulkSuggestions;
  analyzing?: boolean;
  analysisError?: string;
  errors: string[];
};
export type Councilor = { id: string | number; name: string };
export type EventOption = Event & { eventCategory?: string; category?: string; eventDate?: string | Date; eventNumber?: number };
export type DocumentOption = { id: number; documentType?: string; documentNumber?: number; documentDate?: string | Date; description?: string };

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return <div className="space-y-1.5"><Label>{label}</Label>{children}{hint && <p className="text-xs text-muted-foreground">{hint}</p>}</div>;
}

export function SelectField({ label, value, options, placeholder, onChange, disabled }: {
  label: string; value: string; options: string[]; placeholder: string; onChange: (value: string) => void; disabled?: boolean;
}) {
  return <Field label={label}>
    <Select value={value} onValueChange={onChange} disabled={disabled || options.length === 0}>
      <SelectTrigger aria-label={label}><SelectValue placeholder={options.length ? placeholder : "Opções indisponíveis"} /></SelectTrigger>
      <SelectContent>{options.map((option) => <SelectItem key={option} value={option}>{option}</SelectItem>)}</SelectContent>
    </Select>
    {options.length === 0 && <p className="text-xs text-amber-700">Nenhuma opção configurada. Cadastre opções nas configurações de atividades e documentos.</p>}
  </Field>;
}

export default function BulkRecordEditor({ module, entry, index, disabled, types, categories, statuses, exercises, councilors, events, activities, documents, onChange, onRemove, onAnalyze }: {
  module: BulkModule; entry: BulkEntry; index: number; disabled: boolean; types: string[]; categories: string[]; statuses: string[]; exercises: string[];
  councilors: Councilor[]; events: EventOption[]; activities: LegislativeActivity[]; documents: DocumentOption[];
  onChange: (key: string, value: unknown) => void; onRemove: () => void; onAnalyze: () => void;
}) {
  const values = entry.values;
  const set = (key: string, value: unknown) => onChange(key, value);
  const selectedAuthors = Array.isArray(values.authorIds) ? values.authorIds as string[] : [];
  const selectOptionalId = (key: string, value: string) => set(key, value === "none" ? undefined : Number(value));

  return <Card className="overflow-hidden border-border/80">
    <CardHeader className="bg-muted/30 pb-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <div className="mt-0.5 rounded-md bg-primary/10 p-2 text-primary"><FileText className="h-4 w-4" /></div>
          <div className="min-w-0">
            <CardTitle className="text-base">Arquivo {index + 1}</CardTitle>
            <CardDescription className="mt-1 break-all">{entry.file.name} · {(entry.file.size / 1024 / 1024).toFixed(2)} MB</CardDescription>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {entry.analysis && <Badge variant="outline">Analisado: {entry.analysis.method}</Badge>}
          <Button type="button" variant="outline" size="sm" onClick={onAnalyze} disabled={disabled || entry.analyzing}>
            {entry.analyzing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ScanSearch className="mr-2 h-4 w-4" />}
            {entry.analyzing ? "Analisando" : "Analisar arquivo"}
          </Button>
          <Button type="button" variant="ghost" size="icon" aria-label={`Remover ${entry.file.name}`} onClick={onRemove} disabled={disabled}>
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </CardHeader>
    <CardContent className="space-y-5 pt-5">
      {(entry.analysisError || entry.errors.length > 0) && <Alert variant="destructive">
        <AlertTitle>{entry.analysisError ? "A análise não foi concluída" : "Revise os campos deste arquivo"}</AlertTitle>
        <AlertDescription className="whitespace-pre-line">
          {[entry.analysisError, ...entry.errors].filter(Boolean).join("\n")}
        </AlertDescription>
      </Alert>}
      {entry.analysis && <div className="rounded-lg border border-primary/20 bg-primary/[0.035] p-4">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-semibold">Resultado da leitura</p>
          <Badge variant="secondary">{entry.analysis.method}</Badge>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">Revise cada sugestão antes de salvar. A leitura é opcional e os dados podem ser preenchidos manualmente.</p>
        {entry.analysis.warnings.length > 0 && <ul className="mt-3 list-inside list-disc text-sm text-amber-800">{entry.analysis.warnings.map((warning, i) => <li key={`${warning}-${i}`}>{warning}</li>)}</ul>}
        {entry.analysis.excerpt && <details className="mt-3 text-sm"><summary className="cursor-pointer font-medium">Trecho usado na análise</summary><p className="mt-2 whitespace-pre-wrap rounded bg-background p-3 text-muted-foreground">{entry.analysis.excerpt}</p></details>}
      </div>}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Field label={`Número ${module === "document" ? "(opcional)" : ""}`} hint={module === "document" ? "Deixe vazio para gerar no servidor." : undefined}>
          <Input aria-label="Número" type="number" min="1" value={values.number == null ? "" : String(values.number)}
            onChange={(e) => set("number", e.target.value === "" ? undefined : Number(e.target.value))} disabled={disabled} />
        </Field>
        <Field label="Data">
          <Input aria-label="Data" type="date" value={String(values.date ?? "")} onChange={(e) => set("date", e.target.value)} disabled={disabled} />
        </Field>
        <SelectField label="Tipo" value={String(values.type ?? "")} options={types} placeholder="Selecione o tipo" onChange={(v) => set("type", v)} disabled={disabled} />
        {module === "document" && <Field label="Categoria (opcional)">
          <Select value={String(values.category || "none")} onValueChange={(v) => set("category", v === "none" ? "" : v)} disabled={disabled}>
            <SelectTrigger aria-label="Categoria"><SelectValue placeholder="Sem categoria" /></SelectTrigger>
            <SelectContent><SelectItem value="none">Sem categoria</SelectItem>{categories.map((category) => <SelectItem key={category} value={category}>{category}</SelectItem>)}</SelectContent>
          </Select>
        </Field>}
        <SelectField label="Situação" value={String(values.status ?? "")} options={statuses} placeholder="Selecione a situação" onChange={(v) => set("status", v)} disabled={disabled} />
        <SelectField label="Exercício" value={String(values.exercicio ?? "")} options={exercises} placeholder="Selecione o exercício" onChange={(v) => set("exercicio", v)} disabled={disabled} />
        <div className="sm:col-span-2 xl:col-span-3">
          <Field label="Descrição">
            <Textarea aria-label="Descrição" className="min-h-24 resize-y" maxLength={20000} value={String(values.description ?? "")} onChange={(e) => set("description", e.target.value)} disabled={disabled} />
          </Field>
        </div>
      </div>

      {module === "activity" ? <>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Autores da atividade" hint="Selecione um ou mais autores do Legislativo ou Executivo.">
            <div className="max-h-40 space-y-2 overflow-y-auto rounded-md border p-3">
              {councilors.length ? councilors.map((councilor) => {
                const value = String(councilor.id);
                return <label key={value} className="flex cursor-pointer items-center gap-2 text-sm">
                  <Checkbox checked={selectedAuthors.includes(value)} disabled={disabled} onCheckedChange={(checked) => set("authorIds", checked ? [...selectedAuthors, value] : selectedAuthors.filter((author) => author !== value))} />
                  {councilor.name}
                </label>;
              }) : <p className="text-sm text-muted-foreground">Nenhum vereador disponível.</p>}
            </div>
          </Field>
          <div className="space-y-4">
            <Field label="Regime de tramitação">
              <Select value={String(values.regimeTramitacao ?? "")} onValueChange={(v) => set("regimeTramitacao", v)} disabled={disabled}>
                <SelectTrigger aria-label="Regime de tramitação"><SelectValue placeholder="Selecione o regime" /></SelectTrigger>
                <SelectContent><SelectItem value="Ordinária">Ordinária</SelectItem><SelectItem value="Urgente">Urgente</SelectItem></SelectContent>
              </Select>
            </Field>
            <Field label="Tipo de aprovação">
              <Select value={String(values.approvalType || "none")} onValueChange={(v) => set("approvalType", v === "none" ? "" : v)} disabled={disabled}>
                <SelectTrigger aria-label="Tipo de aprovação"><SelectValue placeholder="Não requer aprovação" /></SelectTrigger>
                <SelectContent><SelectItem value="none">Não requer aprovação</SelectItem><SelectItem value="councilors">Aprovação dos vereadores</SelectItem><SelectItem value="committees">Aprovação das comissões</SelectItem></SelectContent>
              </Select>
            </Field>
          </div>
        </div>
      </> : <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Field label="Autoria">
          <Select value={String(values.authorType ?? "")} onValueChange={(v) => set("authorType", v)} disabled={disabled}>
            <SelectTrigger aria-label="Autoria"><SelectValue placeholder="Selecione a autoria" /></SelectTrigger>
            <SelectContent><SelectItem value="Legislativo">Legislativo</SelectItem><SelectItem value="Executivo">Executivo</SelectItem></SelectContent>
          </Select>
        </Field>
        <Field label="Atividade vinculada (opcional)">
          <Select value={values.activityId ? String(values.activityId) : "none"} onValueChange={(v) => selectOptionalId("activityId", v)} disabled={disabled}>
            <SelectTrigger aria-label="Atividade vinculada"><SelectValue placeholder="Nenhuma atividade" /></SelectTrigger>
            <SelectContent><SelectItem value="none">Nenhuma</SelectItem>{activities.map((a: any) => <SelectItem key={a.id} value={String(a.id)}>{a.activityType} nº {a.activityNumber} — {a.description}</SelectItem>)}</SelectContent>
          </Select>
        </Field>
        <Field label="Documento de origem (opcional)">
          <Select value={values.parentDocumentId ? String(values.parentDocumentId) : "none"} onValueChange={(v) => selectOptionalId("parentDocumentId", v)} disabled={disabled}>
            <SelectTrigger aria-label="Documento de origem"><SelectValue placeholder="Nenhum documento" /></SelectTrigger>
            <SelectContent><SelectItem value="none">Nenhum</SelectItem>{documents.map((doc) => <SelectItem key={doc.id} value={String(doc.id)}>{doc.documentType} nº {doc.documentNumber} — {doc.description}</SelectItem>)}</SelectContent>
          </Select>
        </Field>
      </div>}
      <Field label="Evento relacionado (opcional)">
        <Select value={values.eventId ? String(values.eventId) : "none"} onValueChange={(v) => selectOptionalId("eventId", v)} disabled={disabled}>
          <SelectTrigger aria-label="Evento relacionado"><SelectValue placeholder="Nenhum evento" /></SelectTrigger>
          <SelectContent><SelectItem value="none">Nenhum</SelectItem>{events.map((event: any) => <SelectItem key={event.id} value={String(event.id)}>{event.eventCategory ?? event.category} nº {event.eventNumber}{event.eventDate ? ` — ${String(event.eventDate).slice(0, 10)}` : ""}</SelectItem>)}</SelectContent>
        </Select>
      </Field>
    </CardContent>
  </Card>;
}
