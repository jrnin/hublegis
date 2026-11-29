import { useState, type FormEvent } from "react";
import { useMutation, useQuery } from "./_query";
import { RefreshCw, ShieldCheck } from "lucide-react";
import { Button } from "./_ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./_ui/card";
import { Input } from "./_ui/input";
import { Textarea } from "./_ui/textarea";

const API = "/api/ouvidoria-esic/staff/manifestations";

type CaseRow = {
  id: string;
  protocol: string;
  domain: "OUVIDORIA" | "ESIC";
  title: string;
  state: string;
  stateLabel: string;
  unitName: string | null;
  isAnonymous: boolean;
  receivedAt: string;
  currentDueAt: string | null;
};
type CaseDetails = CaseRow & {
  description: string;
  typeLabel: string;
  subjectName: string | null;
  categoryName: string | null;
  identity: { name: string; email: string | null; phone: string | null } | null;
  attachments: { id: string; originalName: string; verifiedMimeType: string; byteLength: number }[];
  availableTransitions: { toState: string; action: string }[];
  extension: { allowed: boolean; remainingDays: number };
  history: { action?: string; fromState: string | null; toState: string; internalNote: string | null; publicNote: string | null; actorId: string | null; previousDueAt?: string | null; newDueAt?: string | null; createdAt: string }[];
};

async function responseJson<T>(response: Response): Promise<T> {
  const body = await response.json();
  if (!response.ok) throw new Error(body.message || "Não foi possível concluir a operação.");
  return body as T;
}

function formatDate(value: string | null) {
  if (!value) return "Sem prazo cadastrado";
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(new Date(value));
}

export default function OuvidoriaEsicCases() {
  const [selectedId, setSelectedId] = useState("");
  const [toState, setToState] = useState("");
  const [internalNote, setInternalNote] = useState("");
  const [publicNote, setPublicNote] = useState("");
  const [notice, setNotice] = useState("");
  const [extensionDays, setExtensionDays] = useState("");
  const [extensionReason, setExtensionReason] = useState("");
  const [extensionNotice, setExtensionNotice] = useState("");
  const queue = useQuery<CaseRow[]>({
    queryKey: [API],
    queryFn: async () => responseJson<CaseRow[]>(await fetch(API, { cache: "no-store" })),
  });
  const detail = useQuery<CaseDetails>({
    queryKey: [API, selectedId],
    enabled: Boolean(selectedId),
    queryFn: async () => responseJson<CaseDetails>(await fetch(`${API}/${selectedId}`, { cache: "no-store" })),
  });
  const transition = useMutation({
    mutationFn: async () => {
      if (!selectedId || !toState) return;
      return responseJson<CaseDetails>(await fetch(`${API}/${selectedId}/transitions`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ toState, internalNote, publicNote }),
      }));
    },
    onSuccess: async () => {
      setNotice("Andamento atualizado.");
      setInternalNote("");
      setPublicNote("");
      setToState("");
      await Promise.all([
        queue.refetch(),
        detail.refetch(),
      ]);
    },
    onError: (error: Error) => setNotice(error.message),
  });
  const extension = useMutation({
    mutationFn: async () => responseJson<CaseDetails>(await fetch(`${API}/${selectedId}/extensions`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ days: Number(extensionDays), reason: extensionReason }),
    })),
    onSuccess: async () => {
      setExtensionNotice("Prazo prorrogado e registrado no histórico.");
      setExtensionDays("");
      setExtensionReason("");
      await Promise.all([queue.refetch(), detail.refetch()]);
    },
    onError: (error: Error) => setExtensionNotice(error.message),
  });

  const cases = queue.data ?? [];
  const selected = cases.find((item) => item.id === selectedId);

  return (
    <div className="space-y-6 pb-10">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="mb-2 flex items-center gap-2 text-sm font-medium text-blue-700"><ShieldCheck className="h-4 w-4" /> Área da equipe</p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Atendimento de manifestações</h1>
          <p className="mt-1 text-sm text-muted-foreground">A lista e os detalhes respeitam o papel funcional e as unidades atribuídas à sua conta.</p>
        </div>
        <Button variant="outline" onClick={() => void queue.refetch()} disabled={queue.isFetching}>
          <RefreshCw className={`mr-2 h-4 w-4 ${queue.isFetching ? "animate-spin" : ""}`} /> Atualizar
        </Button>
      </header>

      {queue.error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {queue.error.message}
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Fila de atendimento</CardTitle>
            <CardDescription>{queue.isLoading ? "Carregando manifestações…" : `${cases.length} manifestação(ões) na sua área de acesso`}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {!queue.isLoading && cases.length === 0 && <p className="rounded-lg bg-slate-50 p-4 text-sm text-muted-foreground">Nenhuma manifestação disponível para suas unidades e papéis.</p>}
            {cases.map((item) => (
              <button
                type="button"
                key={item.id}
                disabled={extension.isPending || transition.isPending}
                onClick={() => {
                  setSelectedId(item.id);
                  setNotice("");
                  setExtensionNotice("");
                  setExtensionDays("");
                  setExtensionReason("");
                }}
                className={`w-full rounded-lg border p-3 text-left transition-colors ${item.id === selectedId ? "border-blue-500 bg-blue-50" : "hover:bg-slate-50"}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="font-mono text-sm font-semibold">{item.protocol}</p>
                  <span className="rounded-full bg-slate-100 px-2 py-1 text-xs">{item.stateLabel}</span>
                </div>
                <p className="mt-2 font-medium text-slate-900">{item.title}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {item.domain === "ESIC" ? "e-SIC" : "Ouvidoria"} · {item.unitName ?? "Sem unidade"} · prazo {formatDate(item.currentDueAt)}
                </p>
              </button>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Detalhes e tramitação</CardTitle>
            <CardDescription>{selected ? `${selected.protocol} · ${selected.stateLabel}` : "Selecione uma manifestação na fila."}</CardDescription>
          </CardHeader>
          <CardContent>
            {!selectedId ? <p className="text-sm text-muted-foreground">Os dados pessoais só aparecem para servidores autorizados na unidade responsável.</p> : detail.isLoading ? (
              <p className="text-sm text-muted-foreground">Carregando detalhes…</p>
            ) : detail.error ? (
              <p role="alert" className="text-sm text-red-700">{detail.error.message}</p>
            ) : detail.data ? (
              <div className="space-y-5">
                <section className="space-y-1 rounded-lg bg-slate-50 p-4 text-sm">
                  <p><strong>Tipo:</strong> {detail.data.typeLabel}</p>
                  <p><strong>Assunto:</strong> {detail.data.subjectName ?? "Não informado"}{detail.data.categoryName ? ` · ${detail.data.categoryName}` : ""}</p>
                  <p><strong>Unidade:</strong> {detail.data.unitName ?? "Não atribuída"}</p>
                  <p><strong>Recebida:</strong> {formatDate(detail.data.receivedAt)}</p>
                  <p><strong>Prazo:</strong> {formatDate(detail.data.currentDueAt)}</p>
                  <p><strong>Identificação:</strong> {detail.data.isAnonymous ? "Anônima" : detail.data.identity?.name ?? "Não informada"}</p>
                  {!detail.data.isAnonymous && detail.data.identity && (
                    <p className="text-slate-600">{[detail.data.identity.email, detail.data.identity.phone].filter(Boolean).join(" · ")}</p>
                  )}
                </section>
                <section>
                  <h2 className="font-semibold">{detail.data.title}</h2>
                  <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{detail.data.description}</p>
                </section>
                {detail.data.attachments.length > 0 && (
                  <section className="space-y-2">
                    <h2 className="font-semibold">Documentos anexados</h2>
                    <ul className="space-y-2">
                      {detail.data.attachments.map((attachment) => (
                        <li key={attachment.id}>
                          <a
                            className="text-sm font-medium text-blue-700 underline underline-offset-2"
                            href={`${API}/${selectedId}/attachments/${attachment.id}`}
                          >
                            {attachment.originalName} · {(attachment.byteLength / (1024 * 1024)).toFixed(2)} MB
                          </a>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
                {detail.data.history.length > 0 && (
                  <section className="space-y-2">
                    <h2 className="font-semibold">Histórico interno</h2>
                    {detail.data.history.map((entry, index) => (
                      <div key={`${entry.createdAt}-${index}`} className="rounded border p-3 text-sm">
                        <p className="font-medium">{entry.action === "MANIFESTATION_DEADLINE_EXTENDED"
                          ? "Prorrogação de prazo"
                          : <>{entry.fromState ? `${entry.fromState} → ` : ""}{entry.toState}</>}</p>
                        <p className="text-xs text-muted-foreground">{formatDate(entry.createdAt)}</p>
                        {entry.actorId && <p className="text-xs text-muted-foreground">Responsável: {entry.actorId}</p>}
                        {entry.newDueAt && <p className="mt-1">Prazo anterior: {formatDate(entry.previousDueAt ?? null)} · Novo prazo: {formatDate(entry.newDueAt)}</p>}
                        {entry.internalNote && <p className="mt-2">{entry.internalNote}</p>}
                        {entry.publicNote && <p className="mt-1 text-blue-800">Visível ao cidadão: {entry.publicNote}</p>}
                      </div>
                    ))}
                  </section>
                )}
                {extensionNotice && <p role="status" className="text-sm text-blue-800">{extensionNotice}</p>}
                {detail.data.extension.allowed && (
                  <form className="space-y-3 rounded-lg border p-4" onSubmit={(event) => { event.preventDefault(); extension.mutate(); }}>
                    <h2 className="font-semibold">Prorrogar prazo</h2>
                    <p className="text-sm text-muted-foreground">Limite restante: {detail.data.extension.remainingDays} dia(s), conforme a regra registrada no recebimento. A consulta pública mostrará a nova data, sem a justificativa interna.</p>
                    <label className="block text-sm font-medium">
                      Dias adicionais
                      <Input type="number" min={1} max={detail.data.extension.remainingDays} step={1} required value={extensionDays} onChange={(event) => setExtensionDays(event.target.value)} />
                    </label>
                    <label className="block text-sm font-medium">
                      Justificativa interna (obrigatória)
                      <Textarea required maxLength={5000} rows={3} value={extensionReason} onChange={(event) => setExtensionReason(event.target.value)} />
                    </label>
                    <Button type="submit" disabled={extension.isPending || transition.isPending || !extensionReason.trim() || !Number.isInteger(Number(extensionDays)) || Number(extensionDays) < 1 || Number(extensionDays) > detail.data.extension.remainingDays}>
                      {extension.isPending ? "Salvando…" : "Prorrogar e registrar"}
                    </Button>
                  </form>
                )}
                {detail.data.availableTransitions.length > 0 && (
                  <form className="space-y-3 rounded-lg border p-4" onSubmit={(event) => { event.preventDefault(); transition.mutate(); }}>
                    <h2 className="font-semibold">Atualizar andamento</h2>
                    <label className="block text-sm font-medium">
                      Próximo estado
                      <select className="mt-1 w-full rounded-md border bg-white p-2.5" value={toState} onChange={(event) => setToState(event.target.value)} required>
                        <option value="">Selecione a transição</option>
                        {detail.data.availableTransitions.map((item) => <option key={item.toState} value={item.toState}>{item.action}</option>)}
                      </select>
                    </label>
                    <label className="block text-sm font-medium">
                      Nota interna (não aparece para o cidadão)
                      <Textarea value={internalNote} onChange={(event) => setInternalNote(event.target.value)} maxLength={5000} rows={3} />
                    </label>
                    <label className="block text-sm font-medium">
                      Atualização pública (opcional)
                      <Textarea value={publicNote} onChange={(event) => setPublicNote(event.target.value)} maxLength={5000} rows={3} />
                    </label>
                    {notice && <p role="status" className="text-sm text-blue-800">{notice}</p>}
                    <Button type="submit" disabled={transition.isPending || extension.isPending || !toState}>
                      {transition.isPending ? "Salvando…" : "Salvar atualização"}
                    </Button>
                  </form>
                )}
                {!detail.data.availableTransitions.length && <p className="text-sm text-muted-foreground">Não há transições permitidas para este estado e seu papel.</p>}
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}