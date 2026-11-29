import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Check, Clock3, Mail, RefreshCw, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  contractNoticeSettingsSchema,
  type ContractNotice,
  type ContractNoticeSettings,
} from "@shared/procurement";
import {
  A,
  EmptyState,
  ErrorState,
  Field,
  LoadingState,
  PageTitle,
  Panel,
  localDate,
  procurementRequest,
  useProcurementData,
} from "./shared";

type ContractNoticesResponse = {
  settings: ContractNoticeSettings;
  items: ContractNotice[];
};

const blankSettings: ContractNoticeSettings = {
  enabled: false,
  sender: "",
  recipients: [],
};

const statusStyle: Record<string, string> = {
  pending: "bg-amber-100 text-amber-900",
  sending: "bg-sky-100 text-sky-900",
  retry: "bg-orange-100 text-orange-900",
  accepted: "bg-emerald-100 text-emerald-900",
  delivered: "bg-green-100 text-green-900",
  bounced: "bg-rose-100 text-rose-900",
  complained: "bg-rose-100 text-rose-900",
  failed: "bg-rose-100 text-rose-900",
  cancelled: "bg-stone-200 text-stone-700",
};

const statusLabel: Record<string, string> = {
  pending: "Pendente",
  sending: "Enviando",
  retry: "Nova tentativa",
  accepted: "Aceito pelo provedor",
  delivered: "Entregue",
  bounced: "Devolvido",
  complained: "Marcado como spam",
  failed: "Falhou",
  cancelled: "Cancelado",
};

function NoticeStatus({ status }: { status: string }) {
  const normalized = status.toLowerCase();
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${
        statusStyle[normalized] ?? "bg-stone-100 text-stone-700"
      }`}
    >
      {statusLabel[normalized] ?? status}
    </span>
  );
}

export default function ContractNoticesPanel() {
  const query = useProcurementData<ContractNoticesResponse>(
    `${A}/notices`,
  );
  const [settings, setSettings] =
    useState<ContractNoticeSettings>(blankSettings);
  const initialized = useRef(false);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saveSuccess, setSaveSuccess] = useState(false);

  useEffect(() => {
    if (query.data && !initialized.current) {
      initialized.current = true;
      setSettings(query.data.settings);
    }
  }, [query.data]);

  const updateSettings = (patch: Partial<ContractNoticeSettings>) => {
    setSettings((current) => ({ ...current, ...patch }));
    setSaveError("");
    setSaveSuccess(false);
  };

  const save = async () => {
    const parsed = contractNoticeSettingsSchema.safeParse({
      enabled: settings.enabled,
      sender: settings.sender.trim(),
      recipients: settings.recipients
        .map((recipient) => recipient.trim())
        .filter(Boolean),
    });
    if (!parsed.success) {
      setSaveError(
        parsed.error.issues[0]?.message || "Revise as configurações informadas.",
      );
      setSaveSuccess(false);
      return;
    }

    setBusy(true);
    setSaveError("");
    setSaveSuccess(false);
    try {
      await procurementRequest<unknown>(
        `${A}/notices/settings`,
        "PUT",
        parsed.data,
      );
      setSettings(parsed.data);
      initialized.current = true;
      setSaveSuccess(true);
      void query.refetch();
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : "Não foi possível salvar.",
      );
    } finally {
      setBusy(false);
    }
  };

  if (query.isLoading) return <LoadingState />;
  if (query.error)
    return (
      <ErrorState error={query.error} retry={() => void query.refetch()} />
    );

  const items = query.data?.items ?? [];
  return (
    <div className="mt-5 space-y-5">
      <Panel>
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <PageTitle
            title="Avisos de vencimento"
            description="Configuração privada da equipe administrativa e histórico de entrega."
          />
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#d6e1d8] bg-[#f5f8f2] px-3 py-1.5 text-xs font-semibold text-[#365947]">
            <Mail className="h-3.5 w-3.5" />
            Somente administradores
          </span>
        </div>

        <div className="mb-5 rounded-lg border border-[#dce7dd] bg-[#f7faf6] p-4">
          <div className="flex items-start gap-3">
            <Clock3 className="mt-0.5 h-5 w-5 shrink-0 text-[#0B663C]" />
            <div className="space-y-1 text-sm leading-6 text-[#43584a]">
              <p>
                O serviço verifica contratos automaticamente a cada cinco
                minutos enquanto o servidor estiver em execução. O prazo de
                cada aviso respeita os dias de antecedência configurados no
                próprio contrato.
              </p>
              <p>
                O sistema não reenvia para a mesma combinação de contrato, data
                de término e destinatário. “Aceito pelo provedor” confirma
                apenas o recebimento pelo serviço de e-mail; não significa que
                a mensagem foi entregue.
              </p>
            </div>
          </div>
        </div>

        <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4 rounded-lg border border-[#dce7dd] px-4 py-3">
              <div>
                <p className="font-semibold text-[#244533]">
                  Envio automático
                </p>
                <p className="text-xs text-stone-600">
                  Ative após confirmar remetente e destinatários.
                </p>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-semibold text-[#244533]">
                <input
                  type="checkbox"
                  checked={settings.enabled}
                  onChange={(event) =>
                    updateSettings({ enabled: event.target.checked })
                  }
                  className="h-4 w-4 accent-[#0B663C]"
                  aria-label="Ativar avisos de vencimento"
                />
                {settings.enabled ? "Ativo" : "Desativado"}
              </label>
            </div>
            <Field label="E-mail remetente verificado" required={settings.enabled}>
              <Input
                type="email"
                autoComplete="email"
                maxLength={254}
                value={settings.sender}
                onChange={(event) =>
                  updateSettings({ sender: event.target.value })
                }
                placeholder="avisos@camara.urania.sp.gov.br"
              />
              <p className="mt-1 text-xs text-stone-500">
                Use um endereço já verificado no provedor de e-mail.
              </p>
            </Field>
            <Field
              label="Destinatários"
              required={settings.enabled}
            >
              <Textarea
                rows={5}
                value={settings.recipients.join("\n")}
                onChange={(event) =>
                  updateSettings({
                    recipients: event.target.value.split(/\r?\n/),
                  })
                }
                placeholder={"compras@camara.urania.sp.gov.br\nresponsavel@urania.sp.gov.br"}
                aria-describedby="recipient-help"
              />
              <p id="recipient-help" className="mt-1 text-xs text-stone-500">
                Um endereço por linha, até 30 destinatários. Linhas vazias são
                ignoradas.
              </p>
            </Field>
            {saveError && (
              <p role="alert" className="text-sm font-medium text-rose-700">
                {saveError}
              </p>
            )}
            {saveSuccess && (
              <p role="status" className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-800">
                <Check className="h-4 w-4" />
                Configurações salvas.
              </p>
            )}
            <Button onClick={() => void save()} disabled={busy}>
              <Save className="mr-2 h-4 w-4" />
              {busy ? "Salvando…" : "Salvar configurações"}
            </Button>
          </div>

          <aside className="h-fit rounded-lg border border-amber-200 bg-amber-50/70 p-4 text-sm text-amber-950">
            <div className="flex gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <h3 className="font-bold">O que o histórico registra</h3>
                <p className="mt-1 leading-6">
                  Cada linha corresponde a um aviso para um destinatário;
                  expanda os registros para consultar suas tentativas.
                  Falhas, devoluções e reclamações ficam disponíveis para
                  acompanhamento; esta tela não oferece reenvio manual.
                </p>
              </div>
            </div>
          </aside>
        </div>
      </Panel>

      <Panel>
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <PageTitle
            title="Histórico de notificações"
            description={`${items.length} registro${items.length === 1 ? "" : "s"} retornado${items.length === 1 ? "" : "s"} pela consulta.`}
          />
          <Button
            variant="outline"
            size="sm"
            onClick={() => void query.refetch()}
            disabled={query.isFetching}
          >
            <RefreshCw
              className={`mr-2 h-4 w-4 ${query.isFetching ? "animate-spin" : ""}`}
            />
            {query.isFetching ? "Atualizando…" : "Atualizar histórico"}
          </Button>
        </div>

        {query.isFetching && items.length === 0 ? (
          <LoadingState />
        ) : !items.length ? (
          <EmptyState
            title="Nenhuma notificação registrada"
            detail="Quando um contrato entrar no período de alerta, as tentativas serão listadas aqui."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-left text-sm">
              <thead className="border-b border-[#dce7dd] text-xs uppercase tracking-wide text-stone-500">
                <tr>
                  <th className="py-3 pr-4">Contrato / término</th>
                  <th className="py-3 pr-4">Destinatário</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 pr-4">Tentativas</th>
                  <th className="py-3 pr-4">ID do provedor</th>
                  <th className="py-3">Último erro</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id} className="border-b border-[#e5ece5] align-top last:border-0">
                    <td className="py-4 pr-4 font-semibold text-[#244533]">
                      Contrato {item.contractNumber}
                      <span className="block pt-1 text-xs font-normal text-stone-500">
                        Término: {localDate(item.endDate)}
                      </span>
                    </td>
                    <td className="max-w-[220px] break-all py-4 pr-4">
                      {item.recipient}
                    </td>
                    <td className="py-4 pr-4">
                      <NoticeStatus status={item.status} />
                    </td>
                    <td className="py-4 pr-4 tabular-nums">
                      {item.attempts}
                      {!!item.attemptLog?.length && <details className="mt-1 text-xs">
                        <summary className="cursor-pointer">Ver registros</summary>
                        <ul className="mt-2 space-y-2">
                          {item.attemptLog.map((entry, index) => <li key={index}>
                            {new Date(entry.at).toLocaleString("pt-BR")} — {statusLabel[entry.status] || entry.status}
                            {entry.error && <span className="block text-rose-800">{entry.error}</span>}
                          </li>)}
                        </ul>
                      </details>}
                    </td>
                    <td className="max-w-[180px] break-all py-4 pr-4 font-mono text-xs text-stone-600">
                      {item.providerId || "—"}
                    </td>
                    <td className="max-w-[280px] whitespace-pre-wrap py-4 text-xs text-rose-800">
                      {item.lastError || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
