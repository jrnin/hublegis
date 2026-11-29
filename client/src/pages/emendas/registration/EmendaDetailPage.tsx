import { useEffect, useState, type ChangeEvent } from "react";
import { Link, useParams } from "wouter";
import { ArrowDownToLine, ArrowLeft, FileText, Paperclip, Pencil, Upload } from "lucide-react";
import { MAX_EMENDA_ATTACHMENT_BYTES } from "../../../../../shared/emendas";
import { ErrorNotice, PageFrame, PageHeader } from "../c1-2-ui/shared";
import { emendasRegistrationApi, formatMinorUnits, type RegistrationDetail } from "../registrationApi";

function formatCivilDate(value: string | null) {
  if (!value) return "—";
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
}

function legalNatureLabel(value: string | null, other: string | null) {
  if (value === "public_entity") return "Órgão ou entidade pública";
  if (value === "private_nonprofit") return "Entidade privada sem fins lucrativos";
  if (value === "other") return other || "Outra";
  return "—";
}

function formatCnpj(value: string | null) {
  if (!value) return "Não informado";
  const digits = value.replace(/\D/g, "");
  if (digits.length !== 14) return value;
  return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12)}`;
}

function formatFileSize(value: string) {
  const bytes = Number(value);
  if (!Number.isFinite(bytes) || bytes < 0) return "Tamanho desconhecido";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`;
}

export default function EmendaDetailPage() {
  const params = useParams<{ id: string }>();
  const [detail, setDetail] = useState<RegistrationDetail | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadMessage, setUploadMessage] = useState("");
  const [uploadError, setUploadError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    emendasRegistrationApi.detail(params.id)
      .then((result) => { if (active) setDetail(result); })
      .catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : "Falha ao carregar a emenda."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [params.id]);

  if (loading) return <PageFrame><div className="h-64 animate-pulse rounded-xl bg-muted" aria-label="Carregando emenda" /></PageFrame>;
  if (error || !detail) return <PageFrame><ErrorNotice message={error || "Emenda não encontrada."} /></PageFrame>;
  const record = detail.record;

  async function handleAttachmentChange(event: ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    if (!selected.length) return;

    setUploading(true);
    setUploadError("");
    setUploadMessage("");
    let uploaded = 0;
    const errors: string[] = [];
    for (let index = 0; index < selected.length; index += 1) {
      const file = selected[index];
      if (file.size > MAX_EMENDA_ATTACHMENT_BYTES) {
        errors.push(`${file.name}: ultrapassa o limite de 200 MB.`);
        continue;
      }
      setUploadMessage(`Enviando arquivo ${index + 1} de ${selected.length}: ${file.name}`);
      try {
        await emendasRegistrationApi.uploadDocument(record.id, file);
        uploaded += 1;
      } catch (reason) {
        errors.push(`${file.name}: ${reason instanceof Error ? reason.message : "falha no envio."}`);
      }
    }
    if (uploaded > 0) {
      try {
        setDetail(await emendasRegistrationApi.detail(record.id));
        setUploadMessage(`${uploaded} arquivo(s) anexado(s) com sucesso.`);
      } catch {
        setUploadMessage(`${uploaded} arquivo(s) enviado(s). Atualize a página para ver a lista.`);
      }
    } else {
      setUploadMessage("");
    }
    if (errors.length) setUploadError(errors.join(" "));
    setUploading(false);
  }

  return <PageFrame>
    <div className="mb-5"><Link href="/emendas" className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:text-primary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><ArrowLeft size={16} aria-hidden="true" /> Voltar às emendas</Link></div>
    <PageHeader title={record.code} description={`Exercício ${record.exerciseYear} · versão ${record.version}`}>
      <Link href={`/emendas/${record.id}/edit`} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><Pencil size={16} aria-hidden="true" /> Editar</Link>
    </PageHeader>
    <section className="grid gap-4 rounded-xl border border-border bg-card p-4 text-card-foreground shadow-sm sm:grid-cols-2 sm:p-6">
      {[
        ["Data de apresentação", formatCivilDate(record.presentationDate)],
        ["Valor total", formatMinorUnits(record.totalAmountMinorUnits)],
        ["Esfera", record.sphere],
        ["Órgão processador", record.processingOrganization],
        ["Situação", record.situation],
        ["Coautoria", record.hasCoauthorship ? "Sim" : record.hasCoauthorship === false ? "Não" : "—"],
      ].map(([label, value]) => <div key={label} className="rounded-lg bg-muted/40 p-4">
        <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{label}</p>
        <p className="mt-1 font-semibold">{value}</p>
      </div>)}
      <div className="rounded-lg bg-muted/40 p-4 sm:col-span-2">
        <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Parlamentares e valores indicados</p>
        <ul className="mt-2 space-y-2">
          {(record.authors ?? []).length > 0
            ? record.authors.map((author) => <li key={author.authorId} className="flex flex-wrap justify-between gap-2 text-sm">
              <span>{author.displayName}{author.isPrimary ? " · responsável" : " · coautor"}</span>
              <span className="font-semibold">{formatMinorUnits(author.indicatedAmountMinorUnits)}</span>
            </li>)
            : <li className="text-sm">{record.authorName ?? "Não identificado"}</li>}
        </ul>
      </div>
      {[
        ["Forma de execução", record.executionMethod === "external_transfer" ? "Transferência a destinatário externo pelo Município" : record.executionMethod === "direct_execution" ? "Execução direta" : "—"],
        ["Destinatário", record.recipientName ?? "—"],
        ["Natureza jurídica", legalNatureLabel(record.recipientLegalNature, record.recipientLegalNatureOther)],
        ["CNPJ", formatCnpj(record.recipientCnpj)],
        ["Valor da transferência", formatMinorUnits(record.transferAmountMinorUnits)],
      ].map(([label, value]) => <div key={label} className="rounded-lg bg-muted/40 p-4">
        <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{label}</p>
        <p className="mt-1 font-semibold">{value}</p>
      </div>)}
      <div className="rounded-lg bg-muted/40 p-4 sm:col-span-2">
        <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Objeto</p>
        <p className="mt-2 whitespace-pre-wrap leading-6">{record.object}</p>
      </div>
    </section>
    <section className="mt-6 rounded-xl border border-border bg-card p-4 text-card-foreground shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold"><Paperclip size={18} aria-hidden="true" /> Documentos anexados</h2>
          <p className="mt-1 text-sm text-muted-foreground">Cada arquivo pode ter até 200 MB.</p>
        </div>
        <label className={`inline-flex cursor-pointer items-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 focus-within:outline-none focus-within:ring-2 focus-within:ring-ring ${uploading ? "pointer-events-none opacity-60" : ""}`}>
          <Upload size={16} aria-hidden="true" />
          {uploading ? "Enviando…" : "Anexar documentos"}
          <input
            type="file"
            className="sr-only"
            accept=".pdf,.doc,.docx,.txt,.xls,.xlsx,.ppt,.pptx,.png,.jpg,.jpeg"
            multiple
            disabled={uploading}
            onChange={handleAttachmentChange}
            aria-label="Selecionar documentos para anexar"
          />
        </label>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">Formatos aceitos: PDF, Word, Excel, PowerPoint, TXT, PNG e JPG.</p>
      {uploadMessage && <p className="mt-3 text-sm text-muted-foreground" role="status" aria-live="polite">{uploadMessage}</p>}
      {uploadError && <p className="mt-3 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive" role="alert">{uploadError}</p>}
      {(detail.documents ?? []).length === 0 ? (
        <p className="mt-4 rounded-lg border border-dashed border-border p-5 text-center text-sm text-muted-foreground">Nenhum documento foi anexado a esta emenda.</p>
      ) : (
        <ul className="mt-4 divide-y divide-border rounded-lg border border-border">
          {detail.documents.map((document) => (
            <li key={document.id} className="flex flex-wrap items-center justify-between gap-3 p-3 sm:p-4">
              <div className="flex min-w-0 items-center gap-3">
                <FileText size={19} className="shrink-0 text-primary" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="break-all text-sm font-semibold">{document.fileName}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {formatFileSize(document.sizeBytes)} · {new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(document.uploadedAt))}
                  </p>
                </div>
              </div>
              <a href={document.downloadUrl} className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm font-medium hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <ArrowDownToLine size={16} aria-hidden="true" /> Baixar
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
    <section className="mt-6 rounded-xl border border-border bg-card p-4 text-card-foreground shadow-sm sm:p-6">
      <h2 className="mb-3 text-lg font-semibold">Histórico de alterações</h2>
      {detail.history.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma alteração registrada.</p> : (
        <ol className="space-y-3">
          {detail.history.map((item) => <li key={item.version} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-3 text-sm">
            <span className="font-semibold">Versão {item.version}</span>
            <span className="text-muted-foreground">{new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(item.recordedAt))}</span>
          </li>)}
        </ol>
      )}
    </section>
  </PageFrame>;
}
