import type { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { AlertTriangle, LockKeyhole } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useModuleAccess } from "@/hooks/useModuleAccess";
import { allAccessModules, moduleForPage, normalizeSessionPermissions, sessionAccessModules } from "@shared/moduleAccess";
import { Button } from "@/components/ui/button";

export default function ModuleAccessBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  const { user } = useAuth();
  const access = useModuleAccess();
  const path = location.split("?")[0];
  const isSelfProfile = !!user?.id && /^\/users\/[^/]+(?:\/edit)?$/.test(path) &&
    path.split("/")[2] === String(user.id);

  if (access.isLoading) {
    return (
      <div className="mx-auto my-12 max-w-lg rounded-lg border bg-card p-6 text-center" role="status">
        <div className="mx-auto mb-4 h-8 w-8 animate-pulse rounded-full bg-muted" />
        <h2 className="text-lg font-semibold">Verificando acesso</h2>
        <p className="mt-1 text-sm text-muted-foreground">Aguardando confirmação das permissões da sua conta.</p>
      </div>
    );
  }
  if (access.isError) {
    return (
      <div className="mx-auto my-12 max-w-lg rounded-lg border border-destructive/30 bg-card p-6 text-center">
        <AlertTriangle className="mx-auto mb-3 h-7 w-7 text-destructive" />
        <h2 className="text-lg font-semibold">Não foi possível confirmar seu acesso</h2>
        <p className="mt-2 text-sm text-muted-foreground">Por segurança, o conteúdo permanece bloqueado. Verifique sua conexão e atualize a página.</p>
        <Button className="mt-4" variant="outline" onClick={() => access.refetch()}>Tentar novamente</Button>
      </div>
    );
  }
  if (!access.data) {
    return (
      <div className="mx-auto my-12 max-w-lg rounded-lg border bg-card p-6 text-center">
        <AlertTriangle className="mx-auto mb-3 h-7 w-7 text-destructive" />
        <h2 className="text-lg font-semibold">Acesso não confirmado</h2>
        <p className="mt-2 text-sm text-muted-foreground">Por segurança, nenhum módulo foi liberado. Atualize a página ou procure a administração.</p>
        <Button className="mt-4" variant="outline" onClick={() => access.refetch()}>Tentar novamente</Button>
      </div>
    );
  }

  const admin = access.data.role === "admin";
  const required = moduleForPage(path);
  const allowed = normalizeSessionPermissions(access.data.modules);
  const hasSessionAccess = allowed.includes("sessions") || sessionAccessModules.some(module => allowed.includes(module.id));
  const profilesSettings = path === "/settings/profiles" || path.startsWith("/settings/profiles/");
  const permitted = admin || (profilesSettings ? false : isSelfProfile || (
    required === "sessions" ? hasSessionAccess : required ? allowed.includes(required) : false
  ));
  if (permitted) return <>{children}</>;

  const available = allAccessModules.filter((module) => module.id === "sessions" ? hasSessionAccess : allowed.includes(module.id));
  return (
    <section className="mx-auto my-10 max-w-2xl rounded-xl border border-amber-200 bg-card p-6 shadow-sm sm:p-8">
      <div className="flex items-start gap-4">
        <div className="rounded-lg bg-amber-50 p-3 text-amber-800"><LockKeyhole className="h-6 w-6" /></div>
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-amber-800">Acesso restrito</p>
          <h1 className="mt-1 text-xl font-semibold">Este módulo não está disponível para seu perfil</h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">Se precisar deste recurso, solicite a um administrador a revisão dos módulos habilitados para o seu perfil.</p>
        </div>
      </div>
      {available.length > 0 ? (
        <div className="mt-6 border-t pt-5">
          <p className="mb-3 text-sm font-medium">Você pode acessar</p>
          <div className="flex flex-wrap gap-2">
            {available.map((module) => <Button asChild variant="outline" size="sm" key={module.id}><Link href={module.path}>{module.label}</Link></Button>)}
          </div>
        </div>
      ) : (
        <p className="mt-6 border-t pt-5 text-sm text-muted-foreground">Nenhum módulo foi habilitado para este perfil. Entre em contato com a administração.</p>
      )}
    </section>
  );
}
