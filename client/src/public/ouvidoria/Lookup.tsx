import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { ArrowLeft, Search, ShieldCheck } from "lucide-react";
import { Link } from "wouter";
import "./styles.css";
import type { PublicLookup } from "@shared/ouvidoriaPublic";
import { lookupManifestation, PublicApiError } from "./api";
import { formatDate, lookupError } from "./types";
import AttachmentPreview from "@/components/AttachmentPreview";

type Props = { seed: { protocol: string; autoConsult?: boolean } | null; onSeedConsumed: () => void };
type LookupWithResponseAttachments = PublicLookup & {
  responseAttachments?: { id: string; name: string; mimeType: string; byteLength: number; respondedAt: string }[];
};

function publicSituationTone(label: string) {
  const normalized = label.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (normalized.includes("cancel")) return "is-cancelled";
  if (normalized.includes("conclu") || normalized.includes("finaliz")) return "is-completed";
  return "is-review";
}

export default function Lookup({ seed, onSeedConsumed }: Props) {
  const [protocol, setProtocol] = useState("");
  const [result, setResult] = useState<LookupWithResponseAttachments | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [touched, setTouched] = useState(false);
  const protocolRef = useRef<HTMLInputElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const consult = useCallback(async (value: string) => {
    setTouched(true);
    setError("");
    setResult(null);
    if (!value.trim()) {
      setError("Informe o código da manifestação.");
      return;
    }
    setLoading(true);
    try {
      const data = await lookupManifestation(value.trim()) as LookupWithResponseAttachments;
      setResult(data);
      window.setTimeout(() => headingRef.current?.focus(), 0);
    } catch (error: unknown) {
      setError(error instanceof PublicApiError && [429, 503].includes(error.status) ? error.message : lookupError());
      window.setTimeout(() => headingRef.current?.focus(), 0);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    if (seed) {
      setProtocol(seed.protocol);
      onSeedConsumed();
      if (seed.autoConsult) void consult(seed.protocol);
      else window.setTimeout(() => protocolRef.current?.focus(), 0);
    }
  }, [seed, onSeedConsumed, consult]);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!loading) void consult(protocol);
  };
  return (
    <main className="hl-public">
      <div className="hl-wrap">
        <Link href="/ouvidoria" className="hl-button hl-button-link"><ArrowLeft size={17} aria-hidden="true" />Início</Link>
        <section className="hl-panel hl-step-panel" style={{ maxWidth: 760, margin: "1rem auto" }}>
          <p className="hl-kicker">Acompanhamento por código</p>
          <h1 tabIndex={-1} ref={headingRef}>Consultar manifestação</h1>
          <p className="hl-step-intro">Informe o código da manifestação (protocolo) recebido no comprovante para acompanhar o andamento.</p>
          {!result && <form onSubmit={submit} noValidate>
            <div className="hl-fields">
              <div className="hl-field">
                <label htmlFor="lookup-protocol">Código da manifestação (protocolo)</label>
                <input ref={protocolRef} id="lookup-protocol" className="hl-control" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={40} value={protocol} onChange={(event) => setProtocol(event.target.value)} aria-invalid={touched && !protocol.trim()} aria-describedby={touched && !protocol.trim() ? "lookup-protocol-error" : undefined} />
                {touched && !protocol.trim() && <span className="hl-error" id="lookup-protocol-error">Informe o código da manifestação.</span>}
              </div>
            </div>
            {error && <div className="hl-alert" role="alert">{error}</div>}
            <div className="hl-info"><ShieldCheck size={18} aria-hidden="true" style={{ verticalAlign: "middle", marginRight: 8 }} />Quem tiver o código poderá consultar a situação, os prazos e as movimentações públicas. Dados pessoais e informações internas não são exibidos.</div>
            <button className="hl-button hl-button-primary" type="submit" disabled={loading}>
              <Search size={17} aria-hidden="true" />{loading ? "Consultando…" : "Consultar"}
            </button>
          </form>}
          {loading && <div role="status" aria-live="polite" aria-label="Consultando manifestação"><div className="hl-skeleton" /><div className="hl-skeleton" style={{ width: "70%" }} /></div>}
          {result && <section aria-label="Resultado da consulta">
            <span className="hl-kicker">Protocolo {result.protocol}</span>
            <h2 className={`hl-situation ${publicSituationTone(result.statusLabel)}`} style={{ fontSize: "1.5rem", margin: ".55rem 0" }}><span aria-hidden="true" className="hl-status-dot" />{result.statusLabel}</h2>
            <dl className="hl-result-meta">
              <div><dt>Registrada em</dt><dd>{formatDate(result.openedAt)}</dd></div>
              <div><dt>Prazo</dt><dd>{result.deadline.text}</dd></div>
              <div><dt>Tipo</dt><dd>{result.typeLabel}</dd></div>
              <div><dt>Órgão destinatário</dt><dd>{result.unitName}</dd></div>
              <div><dt>Prazo atual</dt><dd>{formatDate(result.currentDueAt)}</dd></div>
            </dl>
            {result.responseAttachments?.length ? <section className="hl-response-documents" aria-label="Documentos da resposta">
              <div><h3>Documentos da resposta</h3><p>Arquivos disponibilizados pela equipe responsável.</p></div>
              <ul>{result.responseAttachments.map((attachment) => <li key={attachment.id}>
                <div className="hl-response-file">
                <AttachmentPreview
                  name={attachment.name}
                  label={attachment.name}
                  mimeType={attachment.mimeType}
                  url={`/api/public/manifestations/${encodeURIComponent(result.protocol)}/response-attachments/${encodeURIComponent(attachment.id)}`}
                />
                <span>{formatDate(attachment.respondedAt)} · {(attachment.byteLength / (1024 * 1024)).toFixed(2)} MB</span></div>
              </li>)}</ul>
            </section> : null}
            <h3 style={{ fontSize: "1.15rem" }}>Movimentações públicas</h3>
            {result.timeline.length ? <ol className="hl-timeline">
              {result.timeline.map((event, index) => <li key={`${event.date}-${index}`}><time dateTime={event.date}>{formatDate(event.date)}</time><span>{event.description}</span></li>)}
            </ol> : <p className="hl-help">Ainda não há movimentações públicas para exibir.</p>}
            <button type="button" className="hl-button hl-button-secondary" style={{ marginTop: "1.5rem" }} onClick={() => { setResult(null); setProtocol(""); setError(""); setTouched(false); window.setTimeout(() => document.getElementById("lookup-protocol")?.focus(), 0); }}>Fazer outra consulta</button>
          </section>}
        </section>
      </div>
    </main>
  );
}