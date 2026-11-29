import { useState } from "react";
import { Check, Copy, Download, Printer, ArrowRight, ShieldCheck } from "lucide-react";
import { Link } from "wouter";
import type { ReceiptDetails } from "./types";
import { escapeHtml, formatDate } from "./types";

type Props = ReceiptDetails & { onConsult: (protocol: string) => void };

export default function Confirmation({ receipt, unitName, typeLabel, domain, attachmentsCount = 0, onConsult }: Props) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState("");
  const download = () => {
    const html = `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Comprovante ${escapeHtml(receipt.protocol)}</title><style>body{font:16px Arial,sans-serif;color:#183735;max-width:720px;margin:40px auto;padding:20px}h1{font-size:26px}dt{font-size:12px;text-transform:uppercase;color:#526b65;margin-top:20px}dd{margin:5px 0 0;font-weight:bold;overflow-wrap:anywhere}</style><h1>Manifestação registrada</h1><p>Guarde o código da manifestação (protocolo). Ele é suficiente para consultar a situação, os prazos e as movimentações públicas. Quem tiver o código poderá acessar essas informações.</p><dl><dt>Código da manifestação (protocolo)</dt><dd>${escapeHtml(receipt.protocol)}</dd><dt>Data de registro</dt><dd>${escapeHtml(formatDate(receipt.openedAt))}</dd><dt>Serviço</dt><dd>${escapeHtml(domain === "ESIC" ? "Acesso à informação — e-SIC" : "Ouvidoria")}</dd><dt>Tipo</dt><dd>${escapeHtml(typeLabel)}</dd><dt>Órgão destinatário</dt><dd>${escapeHtml(unitName)}</dd><dt>Prazo inicial</dt><dd>${escapeHtml(formatDate(receipt.legalDueAt))}</dd></dl></html>`;
    const url = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `comprovante-${receipt.protocol.replace(/[^a-zA-Z0-9-]/g, "")}.html`;
    anchor.click();
    URL.revokeObjectURL(url);
  };
  const copy = async () => {
    setCopyError("");
    try {
      await navigator.clipboard.writeText(receipt.protocol);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
      setCopyError("Não foi possível copiar automaticamente. Selecione o código ou baixe o comprovante.");
    }
  };
  return (
    <main className="hl-public">
      <article className="hl-wrap hl-panel hl-receipt hl-printable" aria-labelledby="receipt-title">
        <div className="hl-receipt-mark"><Check size={24} aria-hidden="true" /></div>
        <p className="hl-kicker">Registro concluído</p>
        <h1 className="hl-title" id="receipt-title">Manifestação registrada</h1>
        <p className="hl-lead">Guarde o código da manifestação (protocolo) abaixo. Você poderá consultar o andamento apenas informando esse código.</p>
        <dl className="hl-result-meta">
          <div><dt>Código da manifestação (protocolo)</dt><dd>{receipt.protocol}</dd></div>
          <div><dt>Data do registro</dt><dd>{formatDate(receipt.openedAt)}</dd></div>
          <div><dt>Serviço</dt><dd>{domain === "ESIC" ? "Acesso à informação — e-SIC" : "Ouvidoria"}</dd></div>
          <div><dt>Tipo</dt><dd>{typeLabel}</dd></div>
          <div><dt>Órgão destinatário</dt><dd>{unitName}</dd></div>
          {attachmentsCount > 0 && <div><dt>Documentos anexados</dt><dd>{attachmentsCount}</dd></div>}
          <div><dt>Prazo inicial</dt><dd>{formatDate(receipt.legalDueAt)}</dd></div>
        </dl>
         {copyError && <p className="hl-alert hl-print-hide" role="status">{copyError}</p>}
        <div className="hl-info"><ShieldCheck size={18} aria-hidden="true" style={{ verticalAlign: "middle", marginRight: 8 }} />Quem tiver o código poderá consultar a situação, os prazos e as movimentações públicas. Compartilhe-o apenas com quem você deseja permitir esse acompanhamento.</div>
        <div className="hl-inline-actions hl-print-hide">
          <button className="hl-button hl-button-secondary" type="button" onClick={copy}><Copy size={17} aria-hidden="true" />{copied ? "Código copiado" : "Copiar código"}</button>
          <button className="hl-button hl-button-secondary" type="button" onClick={() => window.print()}><Printer size={17} aria-hidden="true" />Imprimir comprovante</button>
          <button className="hl-button hl-button-secondary" type="button" onClick={download}><Download size={17} aria-hidden="true" />Baixar comprovante</button>
        </div>
        <div className="hl-inline-actions hl-print-hide">
          <button className="hl-button hl-button-primary" type="button" onClick={() => onConsult(receipt.protocol)}>Consultar manifestação <ArrowRight size={17} aria-hidden="true" /></button>
          <Link href="/ouvidoria" className="hl-button hl-button-link">Voltar ao início</Link>
        </div>
      </article>
    </main>
  );
}