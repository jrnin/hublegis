import { useEffect, useState } from "react";
import { Link } from "wouter";
import { AlertTriangle, Check, ChevronLeft, Loader2, Save, ShieldCheck } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { allAccessModules, configurableModules, configurableProfiles, profileLabels, sessionAccessModules } from "@shared/moduleAccess";
import type { ModuleAccessConfig, ModuleAccessSettings, AccessModule } from "@shared/moduleAccess";
import { copyPermissions, useModuleAccessSettings, useSaveModuleAccess } from "@/hooks/useModuleAccess";

export default function ProfileAccessSettings() {
  const query = useModuleAccessSettings();
  const save = useSaveModuleAccess();
  const [draft, setDraft] = useState<ModuleAccessSettings | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (query.data) {
      setDraft({ revision: query.data.revision, permissions: copyPermissions(query.data.permissions) });
      setSaved(false);
    }
  }, [query.data]);

  const toggle = (profile: keyof ModuleAccessConfig, module: AccessModule, checked: boolean) => {
    setSaved(false);
    setDraft((current) => current ? ({
      ...current,
      permissions: {
        ...current.permissions,
        [profile]: checked
          ? [...current.permissions[profile], module]
          : current.permissions[profile].filter((id) => id !== module),
      },
    }) : current);
  };
  const dirty = !!draft && !!query.data && JSON.stringify(draft.permissions) !== JSON.stringify(query.data.permissions);
  const handleSave = () => {
    if (draft) save.mutate(draft, { onSuccess: () => setSaved(true) });
  };
  const conflict = save.error instanceof Error && save.error.message.startsWith("409");

  if (query.isLoading) return <main className="mx-auto max-w-5xl space-y-5 px-4 py-8"><div className="h-9 w-72 animate-pulse rounded bg-muted" /><div className="h-40 animate-pulse rounded-lg bg-muted" /><div className="h-80 animate-pulse rounded-lg bg-muted" /></main>;
  if (query.isError) return (
    <main className="mx-auto max-w-4xl space-y-5 px-4 py-8">
      <Button asChild variant="ghost"><Link href="/settings"><ChevronLeft className="mr-2 h-4 w-4" />Configurações</Link></Button>
      <Alert variant="destructive"><AlertTriangle className="h-4 w-4" /><AlertTitle>Configurações indisponíveis</AlertTitle><AlertDescription>Não foi possível carregar os perfis. Confirme que sua conta tem acesso de administrador e tente novamente.</AlertDescription></Alert>
      <Button variant="outline" onClick={() => query.refetch()}>Tentar novamente</Button>
    </main>
  );
  if (!draft) return null;
  const sessionModuleIds = new Set(sessionAccessModules.map(module => module.id));
  const standardModules = configurableModules.filter(module => !sessionModuleIds.has(module.id as typeof sessionAccessModules[number]["id"]));

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 pb-12 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Button asChild variant="ghost" className="-ml-3 mb-2"><Link href="/settings"><ChevronLeft className="mr-2 h-4 w-4" />Configurações</Link></Button>
          <p className="flex items-center gap-2 text-sm font-medium text-primary"><ShieldCheck className="h-4 w-4" />Acesso por perfil</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Módulos disponíveis</h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">Defina quais áreas do sistema podem ser acessadas por cada perfil. A configuração vale para todos os usuários daquele perfil.</p>
        </div>
        <Button onClick={handleSave} disabled={!dirty || save.isPending} className="hidden shrink-0 sm:inline-flex">
          {save.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          {save.isPending ? "Salvando…" : "Salvar alterações"}
        </Button>
      </div>

      <Alert className="border-amber-200 bg-amber-50/70 text-amber-950 [&>svg]:text-amber-800">
        <AlertTriangle className="h-4 w-4" />
        <AlertTitle>Limite desta configuração</AlertTitle>
        <AlertDescription>O acesso a módulos não substitui as autorizações de domínio nem altera ações exclusivas de administradores. Administrador sempre mantém acesso total.</AlertDescription>
      </Alert>

      {conflict && <Alert variant="destructive"><AlertTriangle className="h-4 w-4" /><AlertTitle>Configuração alterada por outra pessoa</AlertTitle><AlertDescription>Seu rascunho foi preservado. Recarregue os dados atuais antes de tentar salvar novamente.</AlertDescription><Button className="mt-3" size="sm" variant="outline" onClick={() => { save.reset(); setDraft(null); query.refetch(); }}>Recarregar configurações</Button></Alert>}
      {save.isError && !conflict && <Alert variant="destructive"><AlertTriangle className="h-4 w-4" /><AlertTitle>Falha ao salvar</AlertTitle><AlertDescription>{save.error.message}. Seu rascunho continua disponível para uma nova tentativa.</AlertDescription></Alert>}
      {saved && <Alert className="border-emerald-200 bg-emerald-50 text-emerald-950"><Check className="h-4 w-4" /><AlertTitle>Alterações salvas</AlertTitle><AlertDescription>As permissões foram atualizadas.</AlertDescription></Alert>}

      <Card className="border-border/80 shadow-sm">
        <CardHeader className="pb-4">
          <CardTitle className="text-lg">Administrador</CardTitle>
          <CardDescription>Perfil com acesso total, definido pelo sistema e não editável nesta tela.</CardDescription>
        </CardHeader>
        <CardContent><div className="flex flex-wrap gap-2">{allAccessModules.map((module) => <span key={module.id} className="rounded-full border bg-muted/50 px-3 py-1 text-xs text-muted-foreground">{module.label}</span>)}</div></CardContent>
      </Card>

      <div className="space-y-4">
        {configurableProfiles.map((profile) => (
          <Card key={profile} className="overflow-hidden border-border/80 shadow-sm">
            <CardHeader className="border-b bg-muted/20 px-5 py-4 sm:px-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div><CardTitle className="text-lg">{profileLabels[profile]}</CardTitle><CardDescription className="mt-1">Selecione os módulos liberados para este perfil.</CardDescription></div>
                <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">{draft.permissions[profile].length} de {configurableModules.length} módulos</span>
              </div>
            </CardHeader>
            <CardContent className="grid gap-x-6 px-5 py-3 sm:grid-cols-2 sm:px-6 lg:grid-cols-3">
              {standardModules.map((module) => {
                const checked = draft.permissions[profile].includes(module.id);
                return <label key={module.id} className="flex min-h-12 cursor-pointer items-center gap-3 border-b py-3 last:border-0 hover:bg-muted/30 sm:px-2">
                  <Checkbox checked={checked} onCheckedChange={(value) => toggle(profile, module.id, value === true)} aria-label={`${module.label} para ${profileLabels[profile]}`} />
                  <span className="text-sm font-medium">{module.label}</span>
                  <span className="sr-only">{checked ? "habilitado" : "desabilitado"}</span>
                </label>;
              })}
            </CardContent>
            <CardContent className="border-t px-5 py-4 sm:px-6">
              <div className="mb-2">
                <h3 className="font-semibold">Gestão de Sessões</h3>
                <p className="mt-1 text-sm text-muted-foreground">Escolha quais submódulos este perfil pode acessar.</p>
              </div>
              <div className="grid gap-x-6 sm:grid-cols-2 lg:grid-cols-3">
                {sessionAccessModules.map((module) => {
                  const checked = draft.permissions[profile].includes(module.id);
                  return <label key={module.id} className="flex min-h-12 cursor-pointer items-center gap-3 border-b py-3 last:border-0 hover:bg-muted/30 sm:px-2">
                    <Checkbox checked={checked} onCheckedChange={(value) => toggle(profile, module.id, value === true)} aria-label={`${module.label} para ${profileLabels[profile]}`} />
                    <span className="text-sm font-medium">{module.label}</span>
                    <span className="sr-only">{checked ? "habilitado" : "desabilitado"}</span>
                  </label>;
                })}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="sticky bottom-3 z-10 flex justify-end rounded-lg border bg-background/95 p-3 shadow-lg backdrop-blur sm:hidden">
        <Button onClick={handleSave} disabled={!dirty || save.isPending} className="w-full">
          {save.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          {save.isPending ? "Salvando…" : "Salvar alterações"}
        </Button>
      </div>
    </main>
  );
}
