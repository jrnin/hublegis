import { useMemo, useState } from "react";
import { Link } from "wouter";
import { useMutation, useQuery } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ActivityDocumentSetting } from "@shared/schema";
import { comparePortugueseAlphabetically } from "@shared/activityDocumentOptions";
import {
  Activity,
  BookOpen,
  CalendarDays,
  Check,
  CheckSquare,
  Edit2,
  FileText,
  Folder,
  Plus,
  Trash2,
  X,
} from "lucide-react";

type SettingModule = "activity" | "document";
type SettingType = "type" | "status" | "exercise" | "category";

const sections: Array<{
  module: SettingModule;
  type: SettingType;
  title: string;
  description: string;
}> = [
  { module: "activity", type: "type", title: "Tipos de Atividade", description: "Tipos disponíveis no cadastro de atividades legislativas." },
  { module: "activity", type: "status", title: "Situações de Atividade", description: "Situações usadas no acompanhamento das atividades." },
  { module: "activity", type: "exercise", title: "Exercícios de Atividade", description: "Exercícios que poderão ser selecionados nas atividades." },
  { module: "document", type: "type", title: "Tipos de Documento", description: "Tipos disponíveis no cadastro de documentos." },
  { module: "document", type: "category", title: "Categorias de Documento", description: "Categorias opcionais disponíveis no cadastro e na consulta pública." },
  { module: "document", type: "status", title: "Situações de Documento", description: "Situações usadas no cadastro e consulta de documentos." },
  { module: "document", type: "exercise", title: "Exercícios de Documento", description: "Exercícios que poderão ser selecionados nos documentos." },
];

function SettingsSection({
  section,
  settings,
  onChanged,
}: {
  section: (typeof sections)[number];
  settings: ActivityDocumentSetting[];
  onChanged: () => void;
}) {
  const { toast } = useToast();
  const [newValue, setNewValue] = useState("");
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingValue, setEditingValue] = useState("");

  const values = useMemo(
    () =>
      settings
        .filter((item) => item.module === section.module && item.settingType === section.type)
        .sort((a, b) => section.type === "type" || section.type === "category"
          ? comparePortugueseAlphabetically(a.value, b.value)
          : a.sortOrder - b.sortOrder || comparePortugueseAlphabetically(a.value, b.value)),
    [settings, section],
  );

  const createMutation = useMutation({
    mutationFn: () =>
      apiRequest("POST", "/api/activity-document-settings", {
        module: section.module,
        settingType: section.type,
        value: newValue.trim(),
        sortOrder: values.length + 1,
      }),
    onSuccess: () => {
      setNewValue("");
      setAdding(false);
      onChanged();
      toast({ title: "Cadastro incluído", description: "O valor foi adicionado às opções disponíveis." });
    },
    onError: (error: Error) => toast({ variant: "destructive", title: "Não foi possível incluir", description: error.message }),
  });

  const updateMutation = useMutation({
    mutationFn: (id: number) =>
      apiRequest("PUT", `/api/activity-document-settings/${id}`, {
        module: section.module,
        settingType: section.type,
        value: editingValue.trim(),
        sortOrder: values.find((item) => item.id === id)?.sortOrder ?? 0,
      }),
    onSuccess: () => {
      setEditingId(null);
      setEditingValue("");
      onChanged();
      toast({ title: "Cadastro alterado" });
    },
    onError: (error: Error) => toast({ variant: "destructive", title: "Não foi possível alterar", description: error.message }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiRequest("DELETE", `/api/activity-document-settings/${id}`),
    onSuccess: () => {
      onChanged();
      toast({ title: "Cadastro excluído" });
    },
    onError: (error: Error) => toast({ variant: "destructive", title: "Não foi possível excluir", description: error.message }),
  });

  const addValue = () => {
    if (!newValue.trim()) return;
    createMutation.mutate();
  };

  return (
    <Card className="w-full overflow-hidden border-border/80 shadow-sm">
      <CardHeader className="flex flex-col gap-4 space-y-0 border-b bg-card px-5 py-5 sm:flex-row sm:items-start sm:justify-between sm:px-7">
        <div className="space-y-1">
          <CardTitle className="text-lg font-semibold tracking-tight">{section.title}</CardTitle>
          <CardDescription>{section.description}</CardDescription>
        </div>
        {!adding && (
          <Button onClick={() => setAdding(true)} className="shrink-0 self-start">
            <Plus className="mr-2 h-4 w-4" />
            Novo Item
          </Button>
        )}
      </CardHeader>
      <CardContent className="px-5 py-5 sm:px-7">
        {adding && (
          <form
            className="mb-5 flex flex-col gap-2 rounded-lg border border-primary/20 bg-primary/[0.035] p-3 sm:flex-row sm:items-end"
            onSubmit={(event) => {
              event.preventDefault();
              addValue();
            }}
          >
            <div className="min-w-0 flex-1 space-y-1.5">
              <label htmlFor={`new-${section.module}-${section.type}`} className="text-sm font-medium">
                Novo {section.type === "exercise" ? "exercício" : section.type === "status" ? "situação" : "tipo"}
              </label>
              <Input
                id={`new-${section.module}-${section.type}`}
                value={newValue}
                onChange={(event) => setNewValue(event.target.value)}
                placeholder="Informe o nome da opção"
                disabled={createMutation.isPending}
                autoFocus
              />
            </div>
            <div className="flex gap-2 sm:pb-0">
              <Button type="submit" disabled={!newValue.trim() || createMutation.isPending}>
                <Plus className="mr-2 h-4 w-4" />
                {createMutation.isPending ? "Salvando..." : "Adicionar"}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setAdding(false);
                  setNewValue("");
                }}
                disabled={createMutation.isPending}
              >
                Cancelar
              </Button>
            </div>
          </form>
        )}

        {values.length === 0 ? (
          <div className="rounded-lg border border-dashed bg-muted/20 px-4 py-8 text-center">
            <p className="text-sm font-medium text-foreground">Nenhum valor cadastrado</p>
            <p className="mt-1 text-sm text-muted-foreground">Adicione a primeira opção para esta lista.</p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-lg border">
            {values.map((item) => (
              <div key={item.id} className="flex min-h-12 items-center gap-2 border-b px-3 py-2 last:border-b-0 sm:px-4">
                {editingId === item.id ? (
                  <>
                    <Input
                      aria-label={`Nome de ${item.value}`}
                      value={editingValue}
                      onChange={(event) => setEditingValue(event.target.value)}
                      onKeyDown={(event) => event.key === "Enter" && editingValue.trim() && updateMutation.mutate(item.id)}
                      autoFocus
                      className="h-8"
                      disabled={updateMutation.isPending}
                    />
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => editingValue.trim() && updateMutation.mutate(item.id)}
                      disabled={!editingValue.trim() || updateMutation.isPending}
                      aria-label="Salvar alteração"
                    >
                      <Check className="h-4 w-4 text-primary" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => setEditingId(null)}
                      disabled={updateMutation.isPending}
                      aria-label="Cancelar alteração"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </>
                ) : (
                  <>
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{item.value}</span>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => {
                        setEditingId(item.id);
                        setEditingValue(item.value);
                      }}
                      disabled={deleteMutation.isPending}
                      aria-label={`Editar ${item.value}`}
                    >
                      <Edit2 className="h-4 w-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => window.confirm(`Excluir "${item.value}"?`) && deleteMutation.mutate(item.id)}
                      disabled={deleteMutation.isPending}
                      aria-label={`Excluir ${item.value}`}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function ActivityDocumentSettings() {
  const { data: settings = [], isLoading, isError, refetch, isFetching } = useQuery<ActivityDocumentSetting[]>({
    queryKey: ["/api/activity-document-settings"],
  });

  const refreshSettings = () => {
    queryClient.invalidateQueries({ queryKey: ["/api/activity-document-settings"] });
  };

  return (
    <div className="container px-4 sm:px-6 lg:px-8 mx-auto py-8">
      <Link href="/settings" className="mb-5 inline-block text-sm font-medium text-primary hover:underline">Todas as configurações</Link>
      <div className="mb-2 flex items-center gap-3">
        <FileText className="h-7 w-7 text-primary" />
        <h1 className="text-2xl font-bold">Configurações de Atividades e Documentos</h1>
      </div>
      <p className="text-muted-foreground mb-6">
        Cadastre, altere ou exclua as opções que aparecem nos formulários de Atividades e Documentos.
      </p>
      <Separator className="mb-6" />

      {isLoading ? (
        <div className="space-y-4" role="status" aria-live="polite" aria-label="Carregando configurações">
          <div className="h-11 animate-pulse rounded-lg bg-muted" />
          <div className="h-64 animate-pulse rounded-xl border bg-muted/50" />
          <span className="sr-only">Carregando configurações...</span>
        </div>
      ) : isError ? (
        <div className="rounded-xl border border-destructive/25 bg-destructive/[0.035] px-5 py-10 text-center" role="alert">
          <p className="font-medium text-destructive">Não foi possível carregar as configurações.</p>
          <p className="mt-1 text-sm text-muted-foreground">Verifique sua conexão e tente novamente.</p>
          <Button className="mt-4" variant="outline" onClick={() => refetch()} disabled={isFetching}>
            {isFetching ? "Tentando novamente..." : "Tentar novamente"}
          </Button>
        </div>
      ) : (
        <Tabs defaultValue="activity-type" className="min-w-0">
          <div className="mb-5 max-w-full overflow-x-auto rounded-lg border bg-card p-1 [scrollbar-width:thin]">
            <TabsList className="h-auto min-w-max justify-start gap-1 rounded-md bg-transparent p-0">
              {sections.map((section) => {
                const value = `${section.module}-${section.type}`;
                const Icon =
                    section.type === "type"
                    ? section.module === "activity" ? Activity : FileText
                    : section.type === "category"
                      ? Folder
                    : section.type === "status"
                      ? CheckSquare
                      : section.module === "activity" ? CalendarDays : BookOpen;
                return (
                  <TabsTrigger
                    key={value}
                    value={value}
                    className="h-10 gap-2 rounded-md px-3 text-sm text-muted-foreground data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm"
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {section.title}
                  </TabsTrigger>
                );
              })}
            </TabsList>
          </div>
          {sections.map((section) => {
            const value = `${section.module}-${section.type}`;
            return (
              <TabsContent key={value} value={value} className="mt-0 min-w-0">
                <SettingsSection section={section} settings={settings} onChanged={refreshSettings} />
              </TabsContent>
            );
          })}
        </Tabs>
      )}
    </div>
  );
}