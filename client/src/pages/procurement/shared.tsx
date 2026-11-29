import {
  Children,
  cloneElement,
  isValidElement,
  useId,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  FileText,
  RefreshCw,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  procurementRequest,
  useProcurementData,
  invalidateProcurement,
} from "@/hooks/useProcurement";
export { procurementRequest, useProcurementData, invalidateProcurement };
import {
  attachmentTypes,
  contractStatuses,
  judgmentCriteria,
  tenderModalities,
  tenderSectors,
  tenderStatuses,
  type ProcurementAttachment,
  type ProcurementEvent,
  type ProcurementMetadata,
  type TenderDetail,
} from "@shared/procurement";
import { SelectTrigger } from "@/components/ui/select";

export const A = "/api/admin/procurement";
export const P = "/api/public/procurement";
export const todayLocal = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(
    new Date(),
  );
export const localDate = (value?: string) =>
  !value ? "—" : value.length === 10 ? value.split("-").reverse().join("/")
    : new Date(value).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
export const moneyLabel = (value?: string | number) => {
  if (value === undefined || value === null || value === "") return "—";
  const n = Number(value);
  return Number.isFinite(n)
    ? new Intl.NumberFormat("pt-BR", {
        style: "currency",
        currency: "BRL",
      }).format(n)
    : String(value);
};
export const statusTone = (value: string) =>
  /vencid|anulada|revogada|rescindido|retirado|fracassada|deserta/i.test(value)
    ? "bg-rose-100 text-rose-800"
    : /vencer|andamento|iniciar|suspensa/i.test(value)
      ? "bg-amber-100 text-amber-900"
      : "bg-emerald-100 text-emerald-900";
export function PageShell({
  children,
  eyebrow = "Câmara Municipal de Urânia",
  title,
  intro,
  actions,
  tone = "institutional",
}: {
  children: ReactNode;
  eyebrow?: string;
  title: string;
  intro?: string;
  actions?: ReactNode;
  tone?: "institutional" | "neutral";
}) {
  return (
    <div className={`${tone === "neutral" ? "procurement-admin-neutral" : "procurement-theme"} min-h-[70vh] ${tone === "neutral" ? "bg-slate-50 text-slate-900" : "bg-[linear-gradient(135deg,#f2f6f2,#e7efe9_58%,#f7f5ed)] text-[#252525]"} px-4 py-6 sm:px-7 sm:py-8`}>
      <div className="mx-auto max-w-7xl">
        {tone === "neutral" ? (
          <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold tracking-tight text-slate-900">{title}</h1>
              {intro && (
                <p className="mt-1 max-w-3xl text-sm text-slate-500 sm:text-base">{intro}</p>
              )}
            </div>
            {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
          </div>
        ) : (
          <div className="mb-8 rounded-2xl bg-[linear-gradient(112deg,#084b30,#0B663C_62%,#169E58)] px-6 py-8 text-white shadow-lg sm:px-9 sm:py-10">
            <p className="text-xs font-bold uppercase tracking-[.2em] text-emerald-100">{eyebrow}</p>
            <div className="mt-3 flex flex-wrap items-end justify-between gap-5">
              <div>
                <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
                {intro && <p className="mt-3 max-w-2xl text-sm leading-6 text-emerald-50 sm:text-base">{intro}</p>}
              </div>
              {actions}
            </div>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}
export function Panel({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`procurement-panel rounded-xl border border-[#d6e1d8] bg-[#fffefa] p-5 shadow-sm sm:p-6 ${className}`}
    >
      {children}
    </section>
  );
}
export function Field({
  label,
  children,
  error,
  required = false,
}: {
  label: string;
  children: ReactNode;
  error?: string;
  required?: boolean;
}) {
  const controlId = useId();
  let assigned = false;
  const connectControl = (node: ReactNode): ReactNode => {
    if (!isValidElement(node)) return node;
    const element = node as ReactElement<{ id?: string; children?: ReactNode }>;
    const componentName =
      typeof node.type === "string"
        ? node.type
        : (node.type as { displayName?: string; name?: string }).displayName ||
          (node.type as { name?: string }).name;
    const isControl =
      node.type === Input ||
      node.type === Textarea ||
      node.type === SelectTrigger ||
      componentName === "input" ||
      componentName === "textarea";
    if (isControl && !assigned) {
      assigned = true;
      return cloneElement(node as ReactElement<{ id?: string }>, {
        id: controlId,
      });
    }
    if (!element.props.children) return node;
    return cloneElement(
      element,
      {},
      Children.map(element.props.children, connectControl),
    );
  };
  return (
    <div className="space-y-1.5">
      <Label
        htmlFor={controlId}
        className="procurement-field-label text-sm font-semibold text-[#294538]"
      >
        {label}
        {required && (
          <span className="text-[#c34324]" aria-hidden="true">
            {" "}
            *
          </span>
        )}
      </Label>
      {Children.map(children, connectControl)}
      {error && (
        <p role="alert" className="text-xs font-medium text-rose-700">
          {error}
        </p>
      )}
    </div>
  );
}
export function LoadingState() {
  return (
    <Panel>
      <div className="animate-pulse space-y-3">
        <div className="h-5 w-44 rounded bg-emerald-100" />
        <div className="h-4 w-full rounded bg-stone-100" />
        <div className="h-4 w-2/3 rounded bg-stone-100" />
      </div>
      <span className="sr-only">Carregando dados</span>
    </Panel>
  );
}
export function ErrorState({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return (
    <Panel>
      <div className="flex gap-3 text-rose-800">
        <AlertCircle />
        <div>
          <h2 className="font-bold">Não foi possível carregar os dados</h2>
          <p className="mt-1 text-sm">
            {error instanceof Error
              ? error.message
              : "Tente novamente em instantes."}
          </p>
          <Button className="mt-4" variant="outline" onClick={retry}>
            <RefreshCw className="mr-2 h-4 w-4" />
            Tentar novamente
          </Button>
        </div>
      </div>
    </Panel>
  );
}
export function EmptyState({
  title,
  detail,
}: {
  title: string;
  detail: string;
}) {
  return (
    <div className="procurement-empty-state rounded-xl border border-dashed border-[#b8cbbd] bg-[#f7faf6] px-5 py-10 text-center">
      <FileText className="mx-auto h-8 w-8 text-[#0B663C]" />
      <h3 className="mt-3 font-bold text-[#244533]">{title}</h3>
      <p className="mt-1 text-sm text-stone-600">{detail}</p>
    </div>
  );
}
export function PageTitle({
  title,
  description,
}: {
  title: string;
  description?: string;
}) {
  return (
    <div className="mb-4">
      <h2 className="procurement-page-title text-xl font-bold text-[#163f2d]">{title}</h2>
      {description && (
        <p className="mt-1 text-sm text-stone-600">{description}</p>
      )}
    </div>
  );
}
export function StatusBadge({ value }: { value: string }) {
  return <Badge className={`border-0 ${statusTone(value)}`}>{value}</Badge>;
}
export function Pager({
  page,
  pageSize,
  total,
  change,
}: {
  page: number;
  pageSize: number;
  total: number;
  change: (next: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="mt-5 flex items-center justify-between gap-3 text-sm text-stone-600">
      <span>
        {total} registro{total === 1 ? "" : "s"} · página {page} de {pages}
      </span>
      <div className="flex gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={page <= 1}
          onClick={() => change(page - 1)}
        >
          <ArrowLeft className="mr-1 h-4 w-4" />
          Anterior
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={page >= pages}
          onClick={() => change(page + 1)}
        >
          Próxima
          <ArrowRight className="ml-1 h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
export function ErrorText({ error }: { error?: unknown }) {
  return error ? (
    <p role="alert" className="text-sm text-rose-700">
      {typeof error === "string"
        ? error
        : error instanceof Error
          ? error.message
          : "Verifique os dados informados."}
    </p>
  ) : null;
}
export function ReasonDialog({
  title,
  onConfirm,
  onCancel,
  inline = false,
  confirmLabel = "Confirmar",
  destructive = false,
  reasonLabel = "Justificativa da alteração",
}: {
  title: string;
  onConfirm: (reason: string) => Promise<void>;
  onCancel: () => void;
  inline?: boolean;
  confirmLabel?: string;
  destructive?: boolean;
  reasonLabel?: string;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <div
      className={
            inline
          ? "mt-5"
          : "fixed inset-0 z-[100] grid place-items-center bg-[#10251b]/55 p-4"
      }
      role={inline ? undefined : "dialog"}
      aria-modal={inline ? undefined : true}
      aria-labelledby="reason-title"
    >
      <div
        className={
          inline
            ? "rounded-lg border border-[#d6e1d8] bg-[#fffefa] p-4"
            : "w-full max-w-lg rounded-xl bg-[#fffefa] p-6 shadow-2xl"
        }
      >
        <h2 id="reason-title" className="text-lg font-bold text-[#163f2d]">
          {title}
        </h2>
        <Field label={reasonLabel} required>
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            minLength={5}
            maxLength={1000}
            rows={4}
            placeholder="Descreva o motivo (mínimo 5 caracteres)"
          />
        </Field>
        <ErrorText error={error} />
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={onCancel} disabled={busy}>
            Cancelar
          </Button>
          <Button
            variant={destructive ? "destructive" : "default"}
            disabled={busy || reason.trim().length < 5}
            onClick={async () => {
              setBusy(true);
              try {
                await onConfirm(reason.trim());
              } catch (e) {
                setError(e instanceof Error ? e.message : "Falha ao salvar.");
                setBusy(false);
              }
            }}
          >
            {busy ? "Salvando…" : confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
export function SearchBar({
  value,
  onChange,
  placeholder = "Buscar",
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <div className="relative">
      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-500" />
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="pl-9"
        placeholder={placeholder}
      />
    </div>
  );
}
export function Disclosure({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <details className="rounded-lg border border-[#dbe5dc] bg-white">
      <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 font-semibold text-[#244533]">
        {title}
        <ChevronDown className="h-4 w-4" />
      </summary>
      <div className="border-t border-[#e3ebe4] p-4 text-sm">{children}</div>
    </details>
  );
}
export const useMeta = (isPublic = false) =>
  useProcurementData<ProcurementMetadata>(`${isPublic ? P : A}/meta`);
export const safeRecord = (value: unknown) => {
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
};
export const queryString = (
  values: Record<string, string | number | undefined>,
) => {
  const p = new URLSearchParams();
  Object.entries(values).forEach(([k, v]) => {
    if (v !== undefined && v !== "") p.set(k, String(v));
  });
  return p.toString();
};
export const attachmentDownload = (file: ProcurementAttachment) =>
  `${file.url}${file.url.includes("?") ? "&" : "?"}download=1`;
export function Timeline({
  events,
  admin = false,
  attachments = [],
}: {
  events: ProcurementEvent[];
  admin?: boolean;
  attachments?: ProcurementAttachment[];
}) {
  if (!events.length)
    return (
      <EmptyState
        title="Histórico em formação"
        detail="As movimentações deste processo serão exibidas aqui."
      />
    );
  const orderedEvents = [...events].sort((a, b) =>
    a.occurredAt.localeCompare(b.occurredAt),
  );
  return (
    <ol className="relative ml-2 space-y-5 border-l border-[#b9d0bf] pl-5">
      {orderedEvents.map((event) => {
        const after =
          event.after && typeof event.after === "object"
            ? (event.after as Record<string, unknown>)
            : {};
        const publicAttachmentId = event.attachmentId;
        const matchIds = [
          event.id,
          after.attachmentId,
          after.id,
          publicAttachmentId,
        ];
        const linked =
          attachments.find((file) => matchIds.includes(file.id)) ||
          (/attachment|document|arquivo|anexo/i.test(
            `${event.action} ${event.summary}`,
          )
            ? attachments.find((file) => file.createdAt === event.occurredAt)
            : undefined);
        return (
          <li key={event.id} className="relative">
            <span className="absolute -left-[1.58rem] top-1.5 h-3 w-3 rounded-full border-2 border-[#0B663C] bg-white" />
            <p className="font-semibold text-[#214633]">{event.summary}</p>
            <p className="mt-1 text-xs text-stone-500">
              {new Date(event.occurredAt).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}
              {admin && event.actorName ? ` · ${event.actorName}` : ""}
            </p>
            {admin && event.reason && (
              <p className="mt-1 text-sm text-stone-600">
                Justificativa: {event.reason}
              </p>
            )}
            {linked && (
              <a
                className="mt-2 inline-flex text-sm text-[#0B663C] underline"
                href={attachmentDownload(linked)}
              >
                {linked.fileName}
              </a>
            )}
            {admin &&
              (event.before !== undefined || event.after !== undefined) && (
                <Disclosure title="Ver dados da alteração">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <pre className="overflow-auto whitespace-pre-wrap rounded bg-stone-50 p-3 text-xs">
                      {safeRecord(event.before ?? "Sem versão anterior")}
                    </pre>
                    <pre className="overflow-auto whitespace-pre-wrap rounded bg-stone-50 p-3 text-xs">
                      {safeRecord(event.after ?? "Sem dados posteriores")}
                    </pre>
                  </div>
                </Disclosure>
              )}
          </li>
        );
      })}
    </ol>
  );
}
export const sharedOptions = {
  attachmentTypes,
  contractStatuses,
  judgmentCriteria,
  tenderModalities,
  tenderSectors,
  tenderStatuses,
};
