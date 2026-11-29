import { Link } from "wouter";
import { ArrowRight, FileText, MessageSquareText, Settings2, ListTree, ShieldCheck, Users } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { useModuleAccess } from "@/hooks/useModuleAccess";
import { moduleForPage } from "@shared/moduleAccess";

export default function SettingsHome() {
  const access = useModuleAccess();
  const confirmed = access.isSuccess && !access.isError && !!access.data;
  const admin = confirmed && access.data.role === "admin";
  const canOpen = (path: string) => {
    if (!confirmed) return false;
    if (path === "/settings/profiles" || path === "/users") return admin;
    const required = moduleForPage(path);
    return admin || (!!required && access.data.modules.includes(required));
  };
  return (
    <main className="container mx-auto space-y-6 px-4 pb-10 sm:px-6 lg:px-8">
      <header className="space-y-2">
        <p className="flex items-center gap-2 text-sm font-medium text-primary"><Settings2 className="h-4 w-4" /> Administração do sistema</p>
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">Configurações</h1>
        <p className="max-w-3xl text-sm leading-6 text-muted-foreground">Escolha o módulo que deseja configurar. As alterações seguem as permissões da sua conta.</p>
      </header>
      <div className="grid gap-4 sm:grid-cols-2">
        {canOpen("/settings/activity-documents") && <Card className="h-full border-border/80 shadow-sm transition-shadow hover:shadow-md"><CardContent className="flex h-full flex-col p-5 sm:p-6">
          <FileText className="mb-4 h-7 w-7 text-primary" />
          <h2 className="text-lg font-semibold tracking-tight">Atividades e documentos</h2>
          <p className="mt-2 flex-1 text-sm leading-6 text-muted-foreground">Tipos, situações e exercícios disponíveis nos formulários legislativos.</p>
          <Link href="/settings/activity-documents" className="mt-5 inline-flex items-center gap-2 self-start text-sm font-semibold text-primary hover:underline">Configurar atividades e documentos <ArrowRight className="h-4 w-4" /></Link>
        </CardContent></Card>}
        {admin && <>
          <Card className="h-full border-border/80 shadow-sm transition-shadow hover:shadow-md"><CardContent className="flex h-full flex-col p-5 sm:p-6">
            <ShieldCheck className="mb-4 h-7 w-7 text-primary" />
            <h2 className="text-lg font-semibold tracking-tight">Acesso por perfil</h2>
            <p className="mt-2 flex-1 text-sm leading-6 text-muted-foreground">Escolha os módulos disponíveis para Restrito, Vereador e Prefeitura.</p>
            <Link href="/settings/profiles" className="mt-5 inline-flex items-center gap-2 self-start text-sm font-semibold text-primary hover:underline">Configurar perfis <ArrowRight className="h-4 w-4" /></Link>
          </CardContent></Card>
          <Card className="h-full border-border/80 shadow-sm transition-shadow hover:shadow-md"><CardContent className="flex h-full flex-col p-5 sm:p-6">
            <Users className="mb-4 h-7 w-7 text-primary" />
            <h2 className="text-lg font-semibold tracking-tight">Gestão de usuários</h2>
            <p className="mt-2 flex-1 text-sm leading-6 text-muted-foreground">Cadastre usuários e atribua o perfil institucional adequado.</p>
            <Link href="/users" className="mt-5 inline-flex items-center gap-2 self-start text-sm font-semibold text-primary hover:underline">Gerenciar usuários <ArrowRight className="h-4 w-4" /></Link>
          </CardContent></Card>
        </>}
        {canOpen("/settings/ouvidoria") && <Card className="h-full border-border/80 shadow-sm transition-shadow hover:shadow-md"><CardContent className="flex h-full flex-col p-5 sm:p-6">
          <MessageSquareText className="mb-4 h-7 w-7 text-primary" />
          <h2 className="text-lg font-semibold tracking-tight">Ouvidoria &amp; e-SIC</h2>
          <p className="mt-2 flex-1 text-sm leading-6 text-muted-foreground">Tipos, unidades, assuntos, categorias, vínculos, responsáveis e RBAC, prazos, protocolos, estados base e auditoria.</p>
          <Link href="/settings/ouvidoria" className="mt-5 inline-flex items-center gap-2 self-start text-sm font-semibold text-primary hover:underline">Configurações da Ouvidoria <ArrowRight className="h-4 w-4" /></Link>
        </CardContent></Card>}
        {canOpen("/settings/menus") && <Card className="h-full border-border/80 shadow-sm transition-shadow hover:shadow-md"><CardContent className="flex h-full flex-col p-5 sm:p-6">
          <ListTree className="mb-4 h-7 w-7 text-primary" />
          <h2 className="text-lg font-semibold tracking-tight">Menus do site</h2>
          <p className="mt-2 flex-1 text-sm leading-6 text-muted-foreground">Organize links, submenus e categorias exibidos na navegação pública.</p>
          <Link href="/settings/menus" className="mt-5 inline-flex items-center gap-2 self-start text-sm font-semibold text-primary hover:underline">Configurar menus <ArrowRight className="h-4 w-4" /></Link>
        </CardContent></Card>}
      </div>
    </main>
  );
}