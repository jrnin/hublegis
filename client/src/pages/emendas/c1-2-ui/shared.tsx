import type { ReactNode } from "react";
import { AlertTriangle, ArrowLeft, LockKeyhole, ShieldCheck } from "lucide-react";
import { Link } from "wouter";

export function PageFrame({ children }: { children: ReactNode }) {
  const developmentOnly =
    typeof import.meta.env !== "undefined" && import.meta.env.DEV === true;
  return (
    <div className="pb-10 text-foreground">
      {developmentOnly && (
        <aside role="note" className="mb-5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <strong className="font-bold">Development — </strong>
          esta etapa grava somente no banco de desenvolvimento <span className="font-mono">heliumdb</span>. O módulo não disponibiliza API de gravação em Production.
        </aside>
      )}
      {children}
    </div>
  );
}

export function PageHeader({
  eyebrow = "",
  title,
  description,
  children,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <header className="mb-6 border-b border-slate-200 pb-5">
      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          {eyebrow && <p className="mb-2 text-sm font-medium text-blue-700">{eyebrow}</p>}
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{title}</h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">{description}</p>
        </div>
        {children}
      </div>
    </header>
  );
}

export function BlockedNotice({ message }: { message?: string }) {
  return (
    <section role="status" aria-live="polite" className="rounded-lg border border-accent bg-accent/30 p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <div className="mt-0.5 rounded-md bg-accent p-2 text-accent-foreground"><LockKeyhole aria-hidden="true" size={18} /></div>
        <div>
          <h2 className="text-sm font-semibold text-foreground">Operação institucional bloqueada</h2>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">
            {message ?? "Não há contexto de autorização institucional nem dados de referência aprovados nesta sessão. Nenhuma consulta ou gravação foi realizada."}
          </p>
          <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-accent-foreground">
            <ShieldCheck aria-hidden="true" size={14} /> Acesso e escopo organizacional não foram presumidos.
          </p>
        </div>
      </div>
    </section>
  );
}

export function ErrorNotice({
  message,
  onRetry,
  title = "Não foi possível carregar esta informação",
}: {
  message: string;
  onRetry?: () => void;
  title?: string;
}) {
  return (
    <section role="alert" className="rounded-lg border border-destructive/25 bg-destructive/5 p-4">
      <div className="flex items-start gap-3">
        <AlertTriangle aria-hidden="true" className="mt-0.5 text-destructive" size={18} />
        <div className="flex-1">
          <p className="text-sm font-semibold text-foreground">{title}</p>
          <p className="mt-1 text-sm text-muted-foreground">{message}</p>
          {onRetry && <button type="button" onClick={onRetry} className="mt-3 text-sm font-semibold text-primary underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">Tentar novamente</button>}
        </div>
      </div>
    </section>
  );
}

export function LoadingRows() {
  return (
    <div aria-label="Carregando registros" className="space-y-3 py-2">
      {[0, 1, 2].map((row) => <div key={row} className="h-[4.5rem] animate-pulse rounded-md bg-muted" />)}
    </div>
  );
}

export function BackLink({ href = "/emendas" }: { href?: string }) {
  return <Link href={href} className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:text-primary/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:ring-ring"><ArrowLeft size={16} aria-hidden="true" /> Voltar</Link>;
}

export function FieldLabel({ children, htmlFor, required = false }: { children: ReactNode; htmlFor: string; required?: boolean }) {
  return <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-semibold text-foreground">{children}{required && <span aria-hidden="true" className="ml-1 text-amber-700">*</span>}</label>;
}

export const inputClass = "w-full rounded-md border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus-visible:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-100 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500";

export function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Data indisponível";
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium", timeStyle: "short" }).format(date);
}
