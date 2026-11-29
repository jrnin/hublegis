import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { Settings2, Shield } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import OuvidoriaEsicCases from "./OuvidoriaEsicCases";

type AccessInfo = { canManage: boolean; canViewAudit: boolean; canViewCases: boolean };

export default function OuvidoriaEsicAdmin() {
  const { data: access, isLoading, error } = useQuery<AccessInfo>({
    queryKey: ["/api/admin/ouvidoria-esic/access"],
  });
  if (isLoading) return <div className="flex min-h-64 items-center justify-center text-sm text-muted-foreground">Verificando permissões…</div>;
  if (error || !access) return <Alert variant="destructive"><Shield className="h-4 w-4" /><AlertTitle>Sem acesso ao módulo</AlertTitle><AlertDescription>{error?.message ?? "A conta não possui um papel funcional ativo no módulo."}</AlertDescription></Alert>;

  return (
    <main className="mx-auto max-w-7xl pb-10">
      {(access.canManage || access.canViewAudit) && <div className="mb-4 flex justify-end"><Link href="/settings/ouvidoria" className="inline-flex items-center gap-2 rounded-md border bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"><Settings2 className="h-4 w-4" />Configurações da Ouvidoria</Link></div>}
      {access.canViewCases ? <OuvidoriaEsicCases /> : <Alert><Shield className="h-4 w-4" /><AlertTitle>Sem permissão de atendimento</AlertTitle><AlertDescription>Sua conta não possui um papel de atendimento para visualizar manifestações. Se você possui acesso de auditoria, utilize a seção dedicada nas configurações.</AlertDescription></Alert>}
    </main>
  );
}
