import { useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, GripVertical, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { SessionAgendaItem, SessionAgendaSection } from "@shared/sessionAgendas";
import { isSessionTurnType, sessionTurnTypes } from "@shared/sessionTurns";
import type { AgendaActivityOption, AgendaDocumentOption } from "./sessionAgendaTypes";

type Props = {
  sections: SessionAgendaSection[];
  activities: AgendaActivityOption[];
  documents: AgendaDocumentOption[];
  disabled?: boolean;
  onChange: (sections: SessionAgendaSection[]) => void;
};

function newId() {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function newItem(kind: SessionAgendaItem["kind"]): SessionAgendaItem {
  return {
    id: newId(),
    kind,
    activityId: null,
    documentId: null,
    title: kind === "avulso" ? "" : "",
    appreciationType: "leitura",
    turn: "",
    quorumRule: "",
    author: "",
    ementa: "",
    legalBasis: "",
  };
}

function formatDocument(document: AgendaDocumentOption) {
  const parent = document.parentDocumentId ? " · versão vinculada" : "";
  return `${document.documentType} nº ${document.documentNumber} · ${document.status}${parent}`;
}

export function SessionAgendaSectionsEditor({ sections, activities, documents, disabled = false, onChange }: Props) {
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({});
  const [expandedItems, setExpandedItems] = useState<Record<string, boolean>>({});

  const updateSection = (sectionId: string, patch: Partial<SessionAgendaSection>) => {
    onChange(sections.map((section) => section.id === sectionId ? { ...section, ...patch } : section));
  };

  const updateItem = (sectionId: string, itemId: string, patch: Partial<SessionAgendaItem>) => {
    onChange(sections.map((section) => section.id !== sectionId ? section : {
      ...section,
      items: section.items.map((item) => item.id === itemId ? { ...item, ...patch } : item),
    }));
  };

  const moveSection = (sectionIndex: number, offset: number) => {
    const nextIndex = sectionIndex + offset;
    if (nextIndex < 0 || nextIndex >= sections.length) return;
    const reordered = [...sections];
    [reordered[sectionIndex], reordered[nextIndex]] = [reordered[nextIndex], reordered[sectionIndex]];
    onChange(reordered);
  };

  const moveItem = (sourceSectionId: string, itemId: string, targetSectionId: string, targetItemId: string) => {
    if (disabled || (sourceSectionId === targetSectionId && itemId === targetItemId)) return;
    const next = sections.map((section) => ({ ...section, items: [...section.items] }));
    const source = next.find((section) => section.id === sourceSectionId);
    const target = next.find((section) => section.id === targetSectionId);
    if (!source || !target) return;
    const sourceIndex = source.items.findIndex((item) => item.id === itemId);
    const targetIndex = target.items.findIndex((item) => item.id === targetItemId);
    if (sourceIndex < 0 || targetIndex < 0) return;
    const [item] = source.items.splice(sourceIndex, 1);
    target.items.splice(targetIndex, 0, item);
    onChange(next);
  };

  const moveItemByButton = (sectionId: string, itemIndex: number, offset: number) => {
    const section = sections.find((candidate) => candidate.id === sectionId);
    const nextIndex = itemIndex + offset;
    if (!section || nextIndex < 0 || nextIndex >= section.items.length) return;
    const items = [...section.items];
    [items[itemIndex], items[nextIndex]] = [items[nextIndex], items[itemIndex]];
    updateSection(sectionId, { items });
  };

  const addItem = (sectionId: string, kind: SessionAgendaItem["kind"]) => {
    const section = sections.find((candidate) => candidate.id === sectionId);
    if (!section) return;
    updateSection(sectionId, { items: [...section.items, newItem(kind)] });
  };

  const removeItem = (sectionId: string, itemId: string) => {
    const section = sections.find((candidate) => candidate.id === sectionId);
    if (!section) return;
    updateSection(sectionId, { items: section.items.filter((item) => item.id !== itemId) });
  };

  const addSection = () => onChange([...sections, { id: newId(), title: "", items: [] }]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Seções e matérias</h2>
          <p className="text-sm text-slate-600">Arraste para ordenar ou use os controles de posição.</p>
        </div>
        <Button type="button" variant="outline" onClick={addSection} disabled={disabled}>
          <Plus className="mr-2 h-4 w-4" aria-hidden="true" /> Nova seção
        </Button>
      </div>

      {sections.length === 0 && (
        <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center text-sm text-slate-600">
          Nenhuma seção criada. Adicione “Expediente”, “Ordem do Dia” ou outra seção configurável.
        </div>
      )}

      {sections.map((section, sectionIndex) => {
        const sectionExpanded = expandedSections[section.id] ?? true;
        const sectionContentId = `agenda-section-content-${section.id}`;

        return (
        <Card key={section.id} className="overflow-hidden border-slate-200">
          <CardHeader className="flex flex-col gap-3 space-y-0 bg-slate-50/70 p-4 sm:flex-row sm:items-start sm:p-5">
            <div className="min-w-0 flex-1 space-y-2">
              <Label htmlFor={`section-${section.id}`}>Nome da seção</Label>
              <Input
                id={`section-${section.id}`}
                value={section.title}
                onChange={(event) => updateSection(section.id, { title: event.target.value })}
                placeholder="Ex.: Expediente"
                maxLength={160}
                disabled={disabled}
              />
              <CardTitle className="text-xs font-normal text-slate-500">
                {section.items.length} {section.items.length === 1 ? "item" : "itens"}
              </CardTitle>
            </div>
            <div className="flex w-full shrink-0 justify-end gap-1 sm:w-auto">
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label={`${sectionExpanded ? "Recolher" : "Expandir"} seção ${section.title || sectionIndex + 1}`}
                aria-expanded={sectionExpanded}
                aria-controls={sectionContentId}
                onClick={() => setExpandedSections((current) => ({ ...current, [section.id]: !sectionExpanded }))}
              >
                {sectionExpanded
                  ? <ChevronDown className="h-4 w-4" aria-hidden="true" />
                  : <ChevronRight className="h-4 w-4" aria-hidden="true" />}
              </Button>
              <Button type="button" size="icon" variant="ghost" aria-label="Mover seção para cima" disabled={disabled || sectionIndex === 0} onClick={() => moveSection(sectionIndex, -1)}>
                <ArrowUp className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Button type="button" size="icon" variant="ghost" aria-label="Mover seção para baixo" disabled={disabled || sectionIndex === sections.length - 1} onClick={() => moveSection(sectionIndex, 1)}>
                <ArrowDown className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Button type="button" size="icon" variant="ghost" aria-label="Excluir seção" disabled={disabled} onClick={() => onChange(sections.filter((entry) => entry.id !== section.id))}>
                <Trash2 className="h-4 w-4 text-rose-700" aria-hidden="true" />
              </Button>
            </div>
          </CardHeader>
          <CardContent id={sectionContentId} className={`space-y-4 p-4 sm:p-5 ${sectionExpanded ? "" : "hidden"}`}>
            {section.items.map((item, itemIndex) => {
              const itemKey = `${section.id}:${item.id}`;
              const itemExpanded = expandedItems[itemKey] ?? true;
              const itemContentId = `agenda-item-content-${section.id}-${item.id}`;

              return (
              <article
                key={item.id}
                className="rounded-lg border border-slate-200 bg-white p-4"
                draggable={!disabled}
                onDragStart={(event) => {
                  event.dataTransfer.setData("text/plain", JSON.stringify({ sectionId: section.id, itemId: item.id }));
                  event.dataTransfer.effectAllowed = "move";
                }}
                onDragOver={(event) => { if (!disabled) event.preventDefault(); }}
                onDrop={(event) => {
                  if (disabled) return;
                  event.preventDefault();
                  try {
                    const source = JSON.parse(event.dataTransfer.getData("text/plain")) as { sectionId: string; itemId: string };
                    moveItem(source.sectionId, source.itemId, section.id, item.id);
                  } catch { /* Ignore non-agenda drag data. */ }
                }}
              >
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <GripVertical className={`h-4 w-4 shrink-0 ${disabled ? "text-slate-300" : "cursor-grab text-slate-400"}`} aria-hidden="true" />
                    <span className="text-sm font-semibold text-slate-800">Item {itemIndex + 1}</span>
                    <span className="truncate text-xs text-slate-500">{item.title || "Sem título"}</span>
                    {item.documentId && !documents.find((document) => document.id === item.documentId)?.hasFile && (
                      <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-900">Documento sem arquivo</span>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label={`${itemExpanded ? "Recolher" : "Expandir"} item ${itemIndex + 1}`}
                      aria-expanded={itemExpanded}
                      aria-controls={itemContentId}
                      onClick={() => setExpandedItems((current) => ({ ...current, [itemKey]: !itemExpanded }))}
                    >
                      {itemExpanded
                        ? <ChevronDown className="h-4 w-4" aria-hidden="true" />
                        : <ChevronRight className="h-4 w-4" aria-hidden="true" />}
                    </Button>
                    <Button type="button" size="icon" variant="ghost" aria-label="Mover item para cima" disabled={disabled || itemIndex === 0} onClick={() => moveItemByButton(section.id, itemIndex, -1)}>
                      <ArrowUp className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    <Button type="button" size="icon" variant="ghost" aria-label="Mover item para baixo" disabled={disabled || itemIndex === section.items.length - 1} onClick={() => moveItemByButton(section.id, itemIndex, 1)}>
                      <ArrowDown className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    <Button type="button" size="icon" variant="ghost" aria-label="Remover item" disabled={disabled} onClick={() => removeItem(section.id, item.id)}>
                      <Trash2 className="h-4 w-4 text-rose-700" aria-hidden="true" />
                    </Button>
                  </div>
                </div>

                <div id={itemContentId} className={itemExpanded ? "grid gap-4 md:grid-cols-2" : "hidden"}>
                  <div className="space-y-2">
                    <Label>Origem do item</Label>
                    <Select
                      value={item.kind}
                      disabled={disabled}
                      onValueChange={(value: SessionAgendaItem["kind"]) => updateItem(section.id, item.id, {
                        kind: value, activityId: null, documentId: null, title: "",
                      })}
                    >
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="activity">Matéria legislativa</SelectItem>
                        <SelectItem value="document">Documento ou versão</SelectItem>
                        <SelectItem value="avulso">Item avulso</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  {item.kind === "activity" && (
                    <div className="space-y-2">
                      <Label>Matéria legislativa</Label>
                      <Select
                        value={item.activityId ? String(item.activityId) : ""}
                        disabled={disabled}
                        onValueChange={(value) => {
                          const activity = activities.find((candidate) => candidate.id === Number(value));
                          updateItem(section.id, item.id, {
                            activityId: Number(value),
                            title: activity?.description ?? item.title,
                            author: activity?.authors.join(", ") ?? item.author,
                          });
                        }}
                      >
                        <SelectTrigger><SelectValue placeholder="Selecione a matéria" /></SelectTrigger>
                        <SelectContent>
                          {activities.map((activity) => (
                            <SelectItem key={activity.id} value={String(activity.id)}>
                              {activity.activityType} nº {activity.activityNumber}/{activity.exercise} · {activity.description}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                  {item.kind === "document" && (
                    <div className="space-y-2">
                      <Label>Documento e versão</Label>
                      <Select
                        value={item.documentId ? String(item.documentId) : ""}
                        disabled={disabled}
                        onValueChange={(value) => {
                          const document = documents.find((candidate) => candidate.id === Number(value));
                          updateItem(section.id, item.id, {
                            documentId: Number(value),
                            title: document ? `${document.documentType} nº ${document.documentNumber}` : item.title,
                            ementa: document?.description ?? item.ementa,
                          });
                        }}
                      >
                        <SelectTrigger><SelectValue placeholder="Selecione a versão documental" /></SelectTrigger>
                        <SelectContent>
                          {documents.map((document) => (
                            <SelectItem key={document.id} value={String(document.id)}>
                              {formatDocument(document)}{!document.hasFile ? " · sem arquivo" : ""}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {item.documentId && !documents.find((document) => document.id === item.documentId)?.hasFile && (
                        <p className="text-xs text-amber-800">Esta versão não possui arquivo anexado. Verifique o documento antes da publicação.</p>
                      )}
                    </div>
                  )}
                  <div className="space-y-2 md:col-span-2">
                    <Label>Título da matéria</Label>
                    <Input value={item.title} onChange={(event) => updateItem(section.id, item.id, { title: event.target.value })} maxLength={400} disabled={disabled} />
                  </div>
                  <div className="space-y-2">
                    <Label>Tipo de apreciação</Label>
                    <Select value={item.appreciationType} disabled={disabled} onValueChange={(value: SessionAgendaItem["appreciationType"]) => updateItem(section.id, item.id, { appreciationType: value })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="leitura">Leitura</SelectItem>
                        <SelectItem value="discussao">Discussão</SelectItem>
                        <SelectItem value="votacao">Votação</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Turno</Label>
                    <Select
                      value={item.turn}
                      onValueChange={(value) => updateItem(section.id, item.id, { turn: value })}
                      disabled={disabled}
                    >
                      <SelectTrigger><SelectValue placeholder="Selecione o turno" /></SelectTrigger>
                      <SelectContent>
                        {item.turn && !isSessionTurnType(item.turn) && (
                          <SelectItem value={item.turn} disabled>{item.turn} · valor anterior</SelectItem>
                        )}
                        {sessionTurnTypes.map((turn) => <SelectItem key={turn} value={turn}>{turn}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Regra de quórum</Label>
                    <Input value={item.quorumRule} onChange={(event) => updateItem(section.id, item.id, { quorumRule: event.target.value })} placeholder="Informe a regra aplicável" maxLength={240} disabled={disabled} />
                  </div>
                  <div className="space-y-2">
                    <Label>Autoria</Label>
                    <Input value={item.author} onChange={(event) => updateItem(section.id, item.id, { author: event.target.value })} maxLength={300} disabled={disabled} />
                  </div>
                  <div className="space-y-2 md:col-span-2">
                    <Label>Ementa</Label>
                    <Textarea value={item.ementa} onChange={(event) => updateItem(section.id, item.id, { ementa: event.target.value })} rows={2} maxLength={4000} disabled={disabled} />
                  </div>
                  <div className="space-y-2 md:col-span-2">
                    <Label>Fundamento</Label>
                    <Textarea value={item.legalBasis} onChange={(event) => updateItem(section.id, item.id, { legalBasis: event.target.value })} rows={2} maxLength={2000} disabled={disabled} />
                  </div>
                </div>
              </article>
              );
            })}

            <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4">
              <Button type="button" variant="outline" size="sm" onClick={() => addItem(section.id, "activity")} disabled={disabled}><Plus className="mr-1.5 h-4 w-4" aria-hidden="true" /> Matéria</Button>
              <Button type="button" variant="outline" size="sm" onClick={() => addItem(section.id, "document")} disabled={disabled}><Plus className="mr-1.5 h-4 w-4" aria-hidden="true" /> Documento</Button>
              <Button type="button" variant="outline" size="sm" onClick={() => addItem(section.id, "avulso")} disabled={disabled}><Plus className="mr-1.5 h-4 w-4" aria-hidden="true" /> Item avulso</Button>
            </div>
          </CardContent>
        </Card>
        );
      })}
    </div>
  );
}
