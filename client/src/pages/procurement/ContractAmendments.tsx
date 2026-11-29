import { useState } from "react";
import { FilePlus2, History, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Contract, ProcurementAttachment, ContractAmendment, AmendmentInput } from "@shared/procurement";
import { A, P, EmptyState, ErrorState, Field, LoadingState, Panel, attachmentDownload, localDate, moneyLabel, procurementRequest, useProcurementData, invalidateProcurement } from "./shared";

type Amendment = ContractAmendment;
type Detail = { contract: Contract; timeline: unknown[]; amendments: Amendment[]; attachments: ProcurementAttachment[] };
type AmendmentForm = AmendmentInput;
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
const blank = (): AmendmentForm => ({ number: "", signatureDate: today(), description: "", type: "Prazo", endDate: "", valueOperation: "", valueChange: "", attachmentIds: [] });

function Effect({ label, value, date }: { label: string; value: string; date: string }) {
  return <div className="rounded-lg border border-[#dce7dd] bg-[#f5f8f2] p-3"><p className="text-[10px] font-bold uppercase tracking-wider text-[#65806a]">{label}</p><p className="mt-1 text-sm font-bold text-[#244533]">{moneyLabel(value)}</p><p className="text-xs text-stone-600">Término: {localDate(date)}</p></div>;
}
function ContractSnapshot({ detail }: { detail: Detail }) {
  const { contract: c, amendments } = detail;
  const original = c.original;
  return <div className="mb-4 grid gap-3 sm:grid-cols-2">
    {original
      ? <Effect label="Registro original" value={original.value} date={original.endDate} />
      : <div className="rounded-lg border border-dashed border-[#c8d7ca] bg-[#f8faf6] p-3"><p className="text-[10px] font-bold uppercase tracking-wider text-[#65806a]">Registro original</p><p className="mt-1 text-sm text-stone-600">Fotografia original não disponível.</p></div>}
    <Effect label="Situação efetiva atual" value={c.value} date={c.endDate} />
    {!original && amendments.length > 0 && <p className="text-xs text-stone-500 sm:col-span-2">Contrato legado: o portal não possui uma fotografia original separada para comparação.</p>}
  </div>;
}
function AmendmentList({ detail, publicMode = false }: { detail: Detail; publicMode?: boolean }) {
  const docs = detail.attachments;
  if (!detail.amendments.length) return <EmptyState title="Nenhum termo aditivo registrado" detail="Não há termos aditivos registrados para este contrato. Alterações antigas não foram convertidas em aditivos." />;
  return <div className="space-y-3">
    {[...detail.amendments].sort((a,b) => b.signatureDate.localeCompare(a.signatureDate) || b.createdAt.localeCompare(a.createdAt)).map((a) => {
      const files = a.attachmentIds.map(id => docs.find(f => f.id === id)).filter((f): f is ProcurementAttachment => !!f);
      return <article key={a.id} className="rounded-xl border border-[#d8e4d9] bg-[#fffefa] p-4">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wider text-[#66806a]">Termo aditivo · {a.type}</p><h3 className="mt-1 text-lg font-bold text-[#214633]">{a.number}</h3><p className="text-xs text-stone-500">Assinado em {localDate(a.signatureDate)}{!publicMode && ` · registrado em ${new Date(a.createdAt).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}`}</p></div><span className="rounded-full bg-[#eaf2e9] px-3 py-1 text-xs font-semibold text-[#31583e]">Registro imutável</span></div>
        <p className="mt-3 whitespace-pre-line text-sm leading-6 text-stone-700">{a.description}</p>
        <div className="mt-4 grid gap-2 sm:grid-cols-2"><Effect label="Antes" value={a.before.value} date={a.before.endDate} /><Effect label="Depois" value={a.after.value} date={a.after.endDate} /></div>
        <div className="mt-3 flex flex-wrap gap-2 text-xs text-stone-600">{a.type !== "Valor" && <span className="rounded bg-[#eff4ee] px-2 py-1">Novo término: {localDate(a.after.endDate)}</span>}{a.type !== "Prazo" && <span className="rounded bg-[#eff4ee] px-2 py-1">{a.valueOperation}: {moneyLabel(a.valueChange)}</span>}</div>
        {files.length > 0 && <div className="mt-4 border-t border-[#e5ece5] pt-3"><p className="mb-2 text-xs font-bold uppercase tracking-wide text-[#58745e]">Documentos comprobatórios</p><div className="flex flex-col gap-2">{files.map(f => <a key={f.id} href={attachmentDownload(f)} className="inline-flex items-center gap-2 text-sm font-semibold text-[#0B663C] underline"><FilePlus2 className="h-4 w-4" />{f.fileName}</a>)}</div></div>}
      </article>;
    })}
  </div>;
}
export function ContractAmendmentDisclosure({ contractId, publicMode = false }: { contractId: string; publicMode?: boolean }) {
  const path = `${publicMode ? P : A}/contracts/${contractId}`;
  const query = useProcurementData<Detail>(path);
  return <div className="mt-4 border-t border-[#dce7dd] pt-4">
    {query.isLoading ? <LoadingState /> : query.error || !query.data ? <ErrorState error={query.error ?? new Error("Não foi possível carregar os termos.")} retry={() => void query.refetch()} /> : <><ContractSnapshot detail={query.data} /><AmendmentList detail={query.data} publicMode={publicMode} /></>}
  </div>;
}
export function ContractAmendmentManager({ contract }: { contract: Contract }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<AmendmentForm>(blank);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const detail = useProcurementData<Detail>(`${A}/contracts/${contract.id}`);
  const usedDocuments = new Set(detail.data?.amendments.flatMap(a => a.attachmentIds) ?? []);
  const availableDocuments = (detail.data?.attachments ?? []).filter(f => f.type === "Aditivo" && !f.withdrawnAt && f.contractId === contract.id && !usedDocuments.has(f.id));
  const hasTerm = form.type !== "Prazo";
  const hasDate = form.type !== "Valor";
  const submit = async () => {
    if (!detail.data || !confirm) return;
    setBusy(true); setError("");
    try {
      await procurementRequest(`${A}/contracts/${contract.id}/amendments`, "POST", { ...form, endDate: hasDate ? form.endDate : "", valueOperation: hasTerm ? form.valueOperation : "", valueChange: hasTerm ? form.valueChange : "", version: detail.data.contract.version });
      await invalidateProcurement(); setForm(blank()); setConfirm(false); setOpen(false); await detail.refetch();
    } catch (e) { setError(e instanceof Error ? e.message : "Não foi possível registrar o termo."); }
    finally { setBusy(false); }
  };
  return <section className="mt-4 rounded-xl border border-[#d7e3d9] bg-[#f7faf6] p-4">
    <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-2"><History className="h-4 w-4 text-[#0B663C]"/><h3 className="font-bold text-[#244533]">Termos aditivos · {contract.number}</h3></div><Button variant="outline" size="sm" onClick={() => { setOpen(!open); setConfirm(false); }}><Plus className="mr-1 h-4 w-4"/>{open ? "Fechar cadastro" : "Registrar termo"}</Button></div>
    {detail.isLoading ? <div className="mt-3"><LoadingState /></div> : detail.error || !detail.data ? <div className="mt-3"><ErrorState error={detail.error ?? new Error("Falha ao carregar contrato.")} retry={() => void detail.refetch()} /></div> : <><ContractSnapshot detail={detail.data}/><AmendmentList detail={detail.data}/></>}
    {open && <div className="mt-4 rounded-xl border border-[#dce7dd] bg-white p-4">
      <p className="mb-4 text-sm text-stone-600">O registro será permanente e atualizará os efeitos financeiros e/ou de vigência do contrato.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Número do termo" required><Input value={form.number} onChange={e=>setForm({...form,number:e.target.value})} maxLength={60}/></Field>
        <Field label="Data de assinatura" required><Input type="date" value={form.signatureDate} onChange={e=>setForm({...form,signatureDate:e.target.value})}/></Field>
        <Field label="Natureza" required><Select value={form.type} onValueChange={v=>setForm({...form,type:v as Amendment["type"]})}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="Prazo">Prazo</SelectItem><SelectItem value="Valor">Valor</SelectItem><SelectItem value="Prazo e valor">Prazo e valor</SelectItem></SelectContent></Select></Field>
        {hasDate && <Field label="Novo término da vigência" required><Input type="date" value={form.endDate} onChange={e=>setForm({...form,endDate:e.target.value})}/></Field>}
        {hasTerm && <><Field label="Operação financeira" required><Select value={form.valueOperation} onValueChange={v=>setForm({...form,valueOperation:v as Amendment["valueOperation"]})}><SelectTrigger><SelectValue placeholder="Selecione"/></SelectTrigger><SelectContent><SelectItem value="Acréscimo">Acréscimo</SelectItem><SelectItem value="Supressão">Supressão</SelectItem></SelectContent></Select></Field><Field label="Valor da alteração (R$)" required><Input inputMode="decimal" value={form.valueChange} onChange={e=>setForm({...form,valueChange:e.target.value.replace(",",".")})} placeholder="0,00"/></Field></>}
        <div className="sm:col-span-2"><Field label="Descrição e justificativa" required><Textarea rows={3} maxLength={5000} value={form.description} onChange={e=>setForm({...form,description:e.target.value})} placeholder="Descreva o objeto do termo e os motivos registrados."/></Field></div>
        <div className="sm:col-span-2"><Field label="Documento(s) Aditivo vinculado(s) a este contrato" required><div className="space-y-2 rounded-lg border border-[#dce7dd] p-3">{availableDocuments.length ? availableDocuments.map(f=><label key={f.id} className="flex cursor-pointer items-start gap-2 text-sm"><input type="checkbox" checked={form.attachmentIds.includes(f.id)} onChange={e=>setForm({...form,attachmentIds:e.target.checked?[...form.attachmentIds,f.id]:form.attachmentIds.filter(id=>id!==f.id)})}/><span><b>{f.fileName}</b><small className="block text-stone-500">Documento de {localDate(f.documentDate)}</small></span></label>) : <p className="text-sm text-stone-600">Nenhum Aditivo ativo disponível. Adicione o documento na página da licitação, selecionando este contrato. Documentos já usados em outro termo não podem ser reutilizados.</p>}</div></Field></div>
      </div>
      <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950"><p className="font-semibold">Antes de confirmar</p><p className="mt-1">A administração deve verificar os dados e os limites legais aplicáveis. O sistema não calcula nem atesta limites legais automaticamente.</p><label className="mt-3 flex items-start gap-2"><input type="checkbox" checked={confirm} onChange={e=>setConfirm(e.target.checked)}/><span>Confirmo que os dados e documentos foram conferidos para registro; a análise jurídica e dos limites legais permanece sob responsabilidade da administração.</span></label></div>
      {error && <p role="alert" className="mt-3 text-sm text-rose-700">{error}</p>}
      <div className="mt-4 flex justify-end gap-2"><Button variant="outline" onClick={()=>setOpen(false)}>Cancelar</Button><Button disabled={busy || !form.number.trim() || !form.description.trim() || !form.signatureDate || !form.attachmentIds.length || (hasDate && !form.endDate) || (hasTerm && (!form.valueChange || !form.valueOperation)) || !confirm} onClick={()=>void submit()}>{busy ? "Registrando…" : "Registrar aditivo"}</Button></div>
    </div>}
  </section>;
}
