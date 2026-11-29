import { randomUUID } from "node:crypto";
import { simulated } from "../environment/policy";
import { ReplitConnectors } from "@replit/connectors-sdk";
import { saoPauloToday, type ContractNoticeSettings, type ContractNotice } from "../../shared/procurement";
import { procurementRecords, type ProcurementSql } from "./store";

type Payload = { from: string; to: string[]; subject: string; text: string };
type Claimed = { id: string; token: string; payload: Payload; attempts: number };
async function bounded<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  try {
    return await Promise.race([work, new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("Resend timeout")), 45000);
    })]);
  } finally { clearTimeout(timer!); }
}
export interface NoticeDelivery {
  send(payload: Payload, key: string): Promise<string>;
  status(id: string): Promise<string>;
}
export class ResendContractDelivery implements NoticeDelivery {
  private connectors?: ReplitConnectors;
  async send(payload: Payload, key: string) {
    if (simulated()) return `simulated-${key}`;
    const response = await bounded((this.connectors ??= new ReplitConnectors()).proxy("resend", "/emails", {
      method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": key },
      body: JSON.stringify(payload),
    }));
    if (!response.ok) throw new Error(`Resend HTTP ${response.status}`);
    const result = await bounded(response.json()) as { id?: string };
    if (!result.id) throw new Error("Resend sem confirmação de aceite");
    return result.id;
  }
  async status(id: string) {
    if (simulated()) {
      if (!id.startsWith("simulated-")) throw new Error("Consulta de envio real bloqueada em desenvolvimento.");
      return "sent";
    }
    const response = await bounded((this.connectors ??= new ReplitConnectors()).proxy("resend", `/emails/${encodeURIComponent(id)}`, { method: "GET" }));
    if (!response.ok) throw new Error(`Resend HTTP ${response.status}`);
    const result = await bounded(response.json()) as { last_event?: string };
    return result.last_event ?? "sent";
  }
}
const envelope = (query: string) => `SELECT COALESCE(jsonb_agg(record),'[]'::jsonb) AS records FROM (${query}) records_source`;
// Used inside the same locked operation as the claim, and checked again immediately before sending.
const eligible = `s.data->>'enabled'='true' AND c.data->>'status'='Ativo'
  AND c.data->>'startDate'<=$1::text AND c.data->>'endDate'>=$1::text
  AND (c.data->>'endDate')::date-$1::date <= (c.data->>'alertDays')::integer
  AND n.end_date=(c.data->>'endDate')::date
  AND (s.data->'recipients') ? n.recipient`;

export class ContractNotices {
  constructor(private sql: ProcurementSql, private delivery: NoticeDelivery) {}
  private async read<T>(query: string, params: unknown[] = []) {
    return procurementRecords<T>(await this.sql.query(envelope(query), params));
  }
  private async write<T>(query: string, params: unknown[] = []) {
    return procurementRecords<T>(await this.sql.lockedWrite(query, params));
  }
  async settings(): Promise<ContractNoticeSettings> {
    return (await this.read<ContractNoticeSettings>("SELECT data AS record FROM procurement_notice_settings WHERE id=1"))[0]
      ?? { enabled: false, sender: "", recipients: [] };
  }
  async configure(settings: ContractNoticeSettings, actorId: string) {
    await this.write(`WITH saved AS (
      INSERT INTO procurement_notice_settings(id,data,updated_by) VALUES(1,$1::jsonb,$2)
      ON CONFLICT(id) DO UPDATE SET data=excluded.data,updated_by=excluded.updated_by,updated_at=now() RETURNING data
    ) ${envelope("SELECT data AS record FROM saved")}`, [JSON.stringify(settings), actorId]);
    return this.settings();
  }
  async history(): Promise<ContractNotice[]> {
    return this.read(`SELECT jsonb_build_object('id',n.id::text,'contractId',n.contract_id::text,
      'contractNumber',c.data->>'number','endDate',n.end_date::text,'recipient',n.recipient,
      'status',n.status,'attempts',n.attempts,'providerId',n.provider_id,'lastError',n.last_error,
      'createdAt',n.created_at,'updatedAt',n.updated_at,'attemptLog',n.attempt_log) AS record
      FROM procurement_contract_notices n JOIN procurement_contracts c ON c.id=n.contract_id
      ORDER BY n.created_at DESC,n.id LIMIT 200`);
  }
  async prepare(today = saoPauloToday()) {
    // Never retry an uncertain acceptance after Resend's 24-hour idempotency retention.
    await this.write(`WITH changed AS (
      UPDATE procurement_contract_notices n SET status=CASE
        WHEN n.first_attempt_at <= now()-interval '23 hours' OR n.attempts>=5 THEN 'failed' ELSE 'cancelled' END,
        last_error=CASE WHEN n.first_attempt_at <= now()-interval '23 hours' THEN 'Aceite incerto: prazo seguro de repetição expirou; confira no Resend.'
          WHEN n.attempts>=5 THEN 'Limite de cinco tentativas atingido.' ELSE 'Aviso suspenso pela configuração ou vigência atual.' END,
        updated_at=now()
      WHERE n.status IN ('pending','retry','sending') AND (n.lease_until IS NULL OR n.lease_until<now())
      AND (NOT EXISTS(SELECT 1 FROM procurement_contracts c CROSS JOIN procurement_notice_settings s
        WHERE c.id=n.contract_id AND s.id=1 AND ${eligible})
        OR n.first_attempt_at<=now()-interval '23 hours' OR n.attempts>=5)
      RETURNING n.id
    ) ${envelope("SELECT jsonb_build_object('id',id::text) AS record FROM changed")}`, [today]);
    await this.write(`WITH added AS (
      INSERT INTO procurement_contract_notices(id,contract_id,end_date,recipient,payload)
      SELECT gen_random_uuid(),c.id,(c.data->>'endDate')::date,r.email,
        jsonb_build_object('from',s.data->>'sender','to',jsonb_build_array(r.email),
          'subject','Aviso de vencimento do contrato ' || (c.data->>'number'),
          'text','Contrato: ' || (c.data->>'number') || E'\\nObjeto: ' || (c.data->>'description')
            || E'\\nVencimento: ' || (c.data->>'endDate') || E'\\nAntecedência configurada: '
            || (c.data->>'alertDays') || E' dias.\\nConsulte a área administrativa de Compras públicas para tomar as providências.')
      FROM procurement_contracts c CROSS JOIN procurement_notice_settings s
      CROSS JOIN LATERAL jsonb_array_elements_text(s.data->'recipients') r(email)
      WHERE s.id=1 AND s.data->>'enabled'='true' AND c.data->>'status'='Ativo'
        AND c.data->>'startDate'<=$1::text AND c.data->>'endDate'>=$1::text
        AND (c.data->>'endDate')::date-$1::date <= (c.data->>'alertDays')::integer
      ON CONFLICT(contract_id,end_date,recipient) DO UPDATE SET status='pending',last_error=NULL,payload=excluded.payload
        WHERE procurement_contract_notices.status='cancelled' AND procurement_contract_notices.attempts=0
      RETURNING id
    ) ${envelope("SELECT jsonb_build_object('id',id::text) AS record FROM added")}`, [today]);
  }
  async claim(today = saoPauloToday()): Promise<Claimed | undefined> {
    const token = randomUUID();
    return (await this.write<Claimed>(`WITH candidate AS (
      SELECT n.id FROM procurement_contract_notices n JOIN procurement_contracts c ON c.id=n.contract_id
      CROSS JOIN procurement_notice_settings s WHERE s.id=1 AND ${eligible}
        AND n.status IN ('pending','retry','sending') AND n.attempts<5 AND n.next_attempt_at<=now()
        AND (n.lease_until IS NULL OR n.lease_until<now())
        AND (n.first_attempt_at IS NULL OR n.first_attempt_at>now()-interval '23 hours')
      ORDER BY n.created_at,n.id LIMIT 1
    ), claimed AS (
      UPDATE procurement_contract_notices n SET status='sending',attempts=attempts+1,
        first_attempt_at=coalesce(first_attempt_at,now()),lease_until=now()+interval '5 minutes',
        claim_token=$2::uuid,updated_at=now(),
        attempt_log=attempt_log || jsonb_build_array(jsonb_build_object('at',now(),'status','sending'))
        FROM candidate c WHERE n.id=c.id RETURNING n.*
    ) ${envelope("SELECT jsonb_build_object('id',id::text,'token',claim_token::text,'payload',payload,'attempts',attempts) AS record FROM claimed")}`, [today, token]))[0];
  }
  async deliver(notice: Claimed, today = saoPauloToday()) {
    const current = await this.read<{ id: string }>(`SELECT jsonb_build_object('id',n.id::text) AS record
      FROM procurement_contract_notices n JOIN procurement_contracts c ON c.id=n.contract_id
      CROSS JOIN procurement_notice_settings s WHERE s.id=1 AND ${eligible}
      AND n.id=$2::uuid AND n.claim_token=$3::uuid AND n.status='sending' AND n.lease_until>now()`,
    [today, notice.id, notice.token]);
    if (!current.length) {
      await this.finish(notice, "cancelled", "", "Aviso suspenso pela configuração ou vigência atual.");
      return;
    }
    try {
      const id = await this.delivery.send(notice.payload, `contract-notice/${notice.id}`);
      await this.finish(notice, "accepted", id, "");
    } catch (error) {
      // Keep payload and provider key unchanged even if acceptance was not received.
      await this.finish(notice, notice.attempts >= 5 ? "failed" : "retry", "",
        `Envio sem confirmação. Confira a conexão Resend e o remetente verificado.${error instanceof Error && /^Resend (HTTP \d{3}|timeout|sem confirmação de aceite)$/.test(error.message) ? ` ${error.message}.` : ""}`);
    }
  }
  private async finish(n: Claimed, status: string, providerId: string, error: string) {
    await this.write(`WITH changed AS (
      UPDATE procurement_contract_notices SET status=$3,provider_id=NULLIF($4::text,''),last_error=NULLIF($5::text,''),
        attempt_log=attempt_log || jsonb_build_array(jsonb_build_object('at',now(),'status',$3::text,'error',$5::text,'providerId',$4::text)),
        lease_until=NULL,next_attempt_at=now()+interval '5 minutes'*power(2,least(attempts,5)),updated_at=now()
      WHERE id=$1::uuid AND claim_token=$2::uuid AND status='sending' RETURNING id
    ) ${envelope("SELECT jsonb_build_object('id',id::text) AS record FROM changed")}`, [n.id, n.token, status, providerId, error]);
  }
  async reconcile() {
    const notices = await this.read<{ id: string; providerId: string }>(`SELECT jsonb_build_object('id',id::text,'providerId',provider_id) AS record
      FROM procurement_contract_notices WHERE status='accepted' AND next_attempt_at<=now() ORDER BY next_attempt_at LIMIT 30`);
    for (const n of notices) {
      let status = "accepted", error = "";
      try {
        const event = await this.delivery.status(n.providerId);
        if (["delivered", "bounced", "complained", "failed"].includes(event)) status = event;
        if (["opened", "clicked"].includes(event)) status = "delivered";
      } catch { error = "Não foi possível consultar a entrega no Resend."; }
      await this.write(`WITH changed AS (
        UPDATE procurement_contract_notices SET status=$2,last_error=NULLIF($3::text,''),updated_at=now(),next_attempt_at=now()+interval '1 hour'
        WHERE id=$1::uuid AND status='accepted' RETURNING id
      ) ${envelope("SELECT jsonb_build_object('id',id::text) AS record FROM changed")}`, [n.id, status, error]);
      await new Promise(resolve => setTimeout(resolve, 600));
    }
  }
  async run() {
    await this.prepare();
    for (let i = 0; i < 30; i++) {
      const n = await this.claim();
      if (!n) break;
      await this.deliver(n);
      await new Promise(resolve => setTimeout(resolve, 600));
    }
    await this.reconcile();
  }
}
export function startContractNotices(notices: ContractNotices) {
  if (simulated()) return () => {};
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try { await notices.run(); }
    catch { console.error("Falha na rotina de avisos de contratos; nova verificação em cinco minutos."); }
    finally { running = false; }
  };
  const timer = setInterval(() => void tick(), 5 * 60 * 1000);
  timer.unref();
  void tick();
  return () => clearInterval(timer);
}
