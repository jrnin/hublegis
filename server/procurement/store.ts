import { randomUUID } from "node:crypto";
import {
  awardStatuses, saoPauloToday, type Tender, type TenderInput, type TenderStatus,
  type Supplier, type SupplierInput, type PublicSupplier, type Contract, type ContractInput,
  type AttachmentInput, type ProcurementAttachment, type ProcurementEvent, type TenderDetail, type ProcurementList,
  type AmendmentInput, type ContractAmendment,
} from "../../shared/procurement";
import { repairProcurementText } from "./encoding";

export interface ProcurementSql {
  query(text: string, params?: unknown[]): Promise<unknown>;
  lockedWrite(text: string, params: unknown[]): Promise<unknown>;
}
export type Actor = { id: string; name: string };
export type SavedDocument = AttachmentInput & { id: string; objectPath: string; fileName: string; mimeType: string; size: number };
export class ProcurementError extends Error {
  constructor(public readonly status: number, message: string) { super(message); }
}
export const PROCUREMENT_WRITE_LOCK = "SELECT 1 AS locked FROM (SELECT pg_advisory_xact_lock(hashtext('procurement-write'))) procurement_lock";
const envelope = (query: string) => `SELECT COALESCE(jsonb_agg(record), '[]'::jsonb) AS records FROM (${query}) records_source`;
export function procurementRecords<T>(value: unknown): T[] {
  if (!Array.isArray(value) || value.length !== 1 || !value[0] || !Array.isArray(value[0].records))
    throw new Error("O banco não retornou uma confirmação válida de Licitações.");
  return value[0].records;
}
const tenderProjection = (a: string) => `${a}.data || jsonb_build_object('id',${a}.id::text,'status',${a}.status,'winnerSupplierId',${a}.winner_supplier_id::text,'version',${a}.version,'createdAt',${a}.created_at,'updatedAt',${a}.updated_at)`;
const supplierProjection = (a: string) => `${a}.data || jsonb_build_object('id',${a}.id::text,'version',${a}.version,'createdAt',${a}.created_at,'updatedAt',${a}.updated_at)`;
const attachmentProjection = (a: string) => `${a}.data || jsonb_build_object('id',${a}.id::text,'tenderId',${a}.tender_id::text,'contractId',coalesce(${a}.contract_id::text,''),'version',${a}.version,'createdAt',${a}.created_at,'withdrawnAt',${a}.withdrawn_at,'withdrawalReason',${a}.withdrawal_reason,'url','/api/public/procurement/attachments/' || ${a}.id::text || '/file')`;
const contractProjection = (today: string) => `c.data || jsonb_build_object('id',c.id::text,'tenderId',c.tender_id::text,'supplierId',c.supplier_id::text,'version',c.version,'createdAt',c.created_at,'updatedAt',c.updated_at,
  'original',(SELECT jsonb_build_object('value',e.after->'data'->>'value','endDate',e.after->'data'->>'endDate','startDate',e.after->'data'->>'startDate','signatureDate',e.after->'data'->>'signatureDate') FROM procurement_events e WHERE e.contract_id=c.id AND e.action='contract.created' ORDER BY e.occurred_at,e.id LIMIT 1),
  'supplierName',s.data->>'name','tenderNumber',t.data->>'number','tenderYear',t.data->'year',
  'daysRemaining',(c.data->>'endDate')::date-${today}::date,
  'validity',CASE WHEN c.data->>'status'<>'Ativo' THEN c.data->>'status'
    WHEN c.data->>'startDate'>${today}::text THEN 'A iniciar' WHEN c.data->>'endDate'<${today}::text THEN 'Vencido'
    WHEN (c.data->>'endDate')::date-${today}::date <= (c.data->>'alertDays')::integer THEN 'A vencer' ELSE 'Vigente' END)`;
const contractJoins = "JOIN procurement_tenders t ON t.id=c.tender_id JOIN procurement_suppliers s ON s.id=c.supplier_id";
type Table = "procurement_tenders" | "procurement_suppliers" | "procurement_contracts" | "procurement_attachments";
export type ListFilters = { q?: string; status?: string; modality?: string; year?: string; validity?: string; tenderId?: string; page?: number; pageSize?: number };
const auditColumns = "id,tender_id,supplier_id,contract_id,actor_id,actor_name,action,summary,reason,before,after";

export class ProcurementStore {
  constructor(private readonly sql: ProcurementSql) {}
  private async rows<T>(query: string, params: unknown[] = []): Promise<T[]> {
    return procurementRecords<T>(await this.sql.query(envelope(query), params))
      .map((record) => repairProcurementText(record));
  }
  private async paginated<T>(query: string, params: unknown[], filters: ListFilters): Promise<ProcurementList<T>> {
    const page = filters.page ?? 1, pageSize = filters.pageSize ?? 20;
    const result = await this.sql.query(`WITH filtered AS (${query})
      SELECT jsonb_build_object('items',COALESCE((SELECT jsonb_agg(record) FROM
        (SELECT record FROM filtered ORDER BY created_at DESC,id LIMIT $${params.length + 1}::integer OFFSET $${params.length + 2}::integer) page_records),'[]'::jsonb),
        'total',(SELECT count(*)::integer FROM filtered),'page',$${params.length + 3}::integer,'pageSize',$${params.length + 1}::integer) AS result`,
    [...params, pageSize, (page - 1) * pageSize, page]);
    if (!Array.isArray(result) || !result[0]?.result || !Array.isArray(result[0].result.items))
      throw new Error("Resposta inválida na consulta de Licitações.");
    return repairProcurementText(result[0].result as ProcurementList<T>);
  }
  async tenders(filters: ListFilters = {}): Promise<ProcurementList<Tender>> {
    const params: unknown[] = [];
    const bind = (v: unknown) => { params.push(v); return `$${params.length}`; };
    const conditions = ["TRUE"];
    if (filters.q) {
      const p = bind(`%${filters.q}%`);
      conditions.push(`(t.data->>'number' ILIKE ${p} OR t.data->>'administrativeProcess' ILIKE ${p} OR t.data->>'description' ILIKE ${p})`);
    }
    if (filters.status) conditions.push(`t.status=${bind(filters.status)}`);
    if (filters.modality) conditions.push(`t.data->>'modality'=${bind(filters.modality)}`);
    if (filters.year) conditions.push(`t.data->>'year'=${bind(filters.year)}`);
    conditions.push("t.data->>'deletedAt' IS NULL");
    return this.paginated(`SELECT ${tenderProjection("t")} AS record,t.created_at,t.id FROM procurement_tenders t WHERE ${conditions.join(" AND ")}`, params, filters);
  }
  async tender(id: string): Promise<Tender | null> {
    return (await this.rows<Tender>(`SELECT ${tenderProjection("t")} AS record FROM procurement_tenders t WHERE t.id=$1::uuid AND t.data->>'deletedAt' IS NULL`, [id]))[0] ?? null;
  }
  async suppliers(filters: ListFilters = {}): Promise<ProcurementList<Supplier>> {
    const q = `%${filters.q ?? ""}%`;
    return this.paginated(`SELECT ${supplierProjection("s")} AS record,s.created_at,s.id FROM procurement_suppliers s
      WHERE s.data->>'name' ILIKE $1 OR s.data->>'tradeName' ILIKE $1 OR s.data->>'document' ILIKE $1`, [q], filters);
  }
  async supplier(id: string): Promise<Supplier | null> {
    return (await this.rows<Supplier>(`SELECT ${supplierProjection("s")} AS record FROM procurement_suppliers s WHERE s.id=$1::uuid`, [id]))[0] ?? null;
  }
  async contracts(filters: ListFilters = {}): Promise<ProcurementList<Contract>> {
    const params: unknown[] = [saoPauloToday()];
    const bind = (v: unknown) => { params.push(v); return `$${params.length}`; };
    const conditions = ["TRUE"];
    if (filters.q) {
      const q = bind(`%${filters.q}%`);
      conditions.push(`(c.data->>'number' ILIKE ${q} OR c.data->>'description' ILIKE ${q} OR s.data->>'name' ILIKE ${q} OR t.data->>'number' ILIKE ${q} OR t.data->>'administrativeProcess' ILIKE ${q})`);
    }
    if (filters.tenderId) conditions.push(`c.tender_id=${bind(filters.tenderId)}::uuid`);
    const validity = filters.validity ? `WHERE records.record->>'validity'=${bind(filters.validity)}` : "";
    return this.paginated(`SELECT * FROM (SELECT ${contractProjection("$1")} AS record,c.created_at,c.id FROM procurement_contracts c ${contractJoins}
      WHERE ${conditions.join(" AND ")}) records ${validity}`, params, filters);
  }
  async contract(id: string): Promise<Contract | null> {
    return (await this.rows<Contract>(`SELECT ${contractProjection("$2")} AS record FROM procurement_contracts c ${contractJoins} WHERE c.id=$1::uuid`, [id, saoPauloToday()]))[0] ?? null;
  }
  async amendments(contractId: string): Promise<ContractAmendment[]> {
    return this.rows(`SELECT a.data || jsonb_build_object('id',a.id::text,'contractId',a.contract_id::text,
      'tenderId',a.tender_id::text,'createdAt',a.created_at,'before',a.before,'after',a.after) AS record
      FROM procurement_contract_amendments a WHERE a.contract_id=$1::uuid ORDER BY a.created_at,a.id`, [contractId]);
  }
  async contractDetail(id: string, publicView = false) {
    const contract = await this.contract(id);
    if (!contract) return null;
    const [timeline, amendments, attachments] = await Promise.all([
      this.timeline("contract", id, publicView), this.amendments(id), this.attachments(contract.tenderId),
    ]);
    return { contract, timeline, amendments, attachments: attachments.filter(a => a.contractId === id) };
  }
  async createAmendment(contractId: string, version: number, input: AmendmentInput, actor: Actor) {
    const id = randomUUID();
    const result = await this.sql.lockedWrite(`WITH eligible AS MATERIALIZED (
      SELECT c.*, round((c.data->>'value')::numeric +
        CASE WHEN $3::jsonb->>'valueOperation'='Acréscimo' THEN ($3::jsonb->>'valueChange')::numeric
          WHEN $3::jsonb->>'valueOperation'='Supressão' THEN -($3::jsonb->>'valueChange')::numeric ELSE 0 END,2) AS new_value,
        coalesce(nullif($3::jsonb->>'endDate',''),c.data->>'endDate') AS new_end
      FROM procurement_contracts c WHERE c.id=$1::uuid AND c.version=$2::integer
      AND NOT EXISTS (
        SELECT 1 FROM jsonb_array_elements_text($3::jsonb->'attachmentIds') d(id)
        WHERE NOT EXISTS(SELECT 1 FROM procurement_attachments a WHERE a.id=d.id::uuid
          AND a.contract_id=c.id AND a.tender_id=c.tender_id AND a.withdrawn_at IS NULL AND a.data->>'type'='Aditivo')
      )
      AND NOT EXISTS(SELECT 1 FROM procurement_contract_amendments a
        WHERE a.data->'attachmentIds' ?| ARRAY(SELECT jsonb_array_elements_text($3::jsonb->'attachmentIds')))
    ), previous AS MATERIALIZED (
      SELECT * FROM eligible WHERE new_value BETWEEN 0 AND 999999999999.99
      AND new_end >= data->>'startDate' AND new_end >= $3::jsonb->>'signatureDate'
      AND (nullif($3::jsonb->>'endDate','') IS NULL OR new_end <> data->>'endDate')
    ), changed AS (
      UPDATE procurement_contracts c SET data=c.data || jsonb_build_object('value',p.new_value::text,'endDate',p.new_end),
        version=c.version+1,updated_at=now() FROM previous p WHERE c.id=p.id RETURNING c.*
    ), created AS (
      INSERT INTO procurement_contract_amendments(id,contract_id,tender_id,data,before,after)
      SELECT $4::uuid,c.id,c.tender_id,$3::jsonb,
        jsonb_build_object('value',p.data->>'value','endDate',p.data->>'endDate'),
        jsonb_build_object('value',c.data->>'value','endDate',c.data->>'endDate')
      FROM changed c JOIN previous p ON p.id=c.id RETURNING *
    ), logged AS (
      INSERT INTO procurement_events(${auditColumns})
      SELECT $5::uuid,a.tender_id,c.supplier_id,c.id,$6,$7,'contract.amendment_created',
        'Termo aditivo ' || (a.data->>'number') || ' — ' || (a.data->>'type') ||
        ': valor ' || (a.before->>'value') || ' → ' || (a.after->>'value') ||
        '; término ' || (a.before->>'endDate') || ' → ' || (a.after->>'endDate'),
        a.data->>'description',a.before,to_jsonb(a) FROM created a JOIN changed c ON c.id=a.contract_id RETURNING id
    ) ${envelope("SELECT jsonb_build_object('id',id::text) AS record FROM created")}`,
    [contractId, version, JSON.stringify(input), id, randomUUID(), actor.id, actor.name]);
    if (procurementRecords<{ id: string }>(result)[0]?.id !== id)
      throw new ProcurementError(409, "Atualize o contrato e confira os dados: documentos ativos do tipo Aditivo, exclusivos deste termo e vinculados a este contrato; prazo alterado e válido; valor final não negativo.");
    return this.contractDetail(contractId);
  }
  async attachments(tenderId: string): Promise<ProcurementAttachment[]> {
    return this.rows(`SELECT ${attachmentProjection("a")} AS record FROM procurement_attachments a WHERE a.tender_id=$1::uuid ORDER BY a.data->>'documentDate',a.created_at,a.id`, [tenderId]);
  }
  async attachment(id: string): Promise<(ProcurementAttachment & { objectPath: string }) | null> {
    return (await this.rows<ProcurementAttachment & { objectPath: string }>(`SELECT ${attachmentProjection("a")} || jsonb_build_object('objectPath',a.object_path) AS record FROM procurement_attachments a WHERE a.id=$1::uuid`, [id]))[0] ?? null;
  }
  async timeline(kind: "tender" | "supplier" | "contract", id: string, publicView = false): Promise<ProcurementEvent[]> {
    const column = { tender: "tender_id", supplier: "supplier_id", contract: "contract_id" }[kind];
    const privateFields = publicView ? "" : `,'actorId',actor_id,'actorName',actor_name,'before',before,'after',after`;
    return this.rows(`SELECT jsonb_build_object('id',id::text,'tenderId',tender_id::text,'supplierId',supplier_id::text,'contractId',contract_id::text,
      'action',action,'summary',summary,'reason',reason,'occurredAt',occurred_at,
      'attachmentId',CASE WHEN action LIKE 'attachment.%' THEN coalesce(after->>'id',before->>'id') ELSE NULL END ${privateFields}) AS record
      FROM procurement_events WHERE ${column}=$1::uuid ORDER BY occurred_at,CASE WHEN action='tender.created' THEN 0 ELSE 1 END,id`, [id]);
  }
  async detail(id: string, publicView = false): Promise<TenderDetail | null> {
    const tender = await this.tender(id);
    if (!tender) return null;
    const [attachments, timeline, contracts, supplier] = await Promise.all([
      this.attachments(id), this.timeline("tender", id, publicView),
      this.contracts({ tenderId: id, pageSize: 200 }), tender.winnerSupplierId ? this.supplier(tender.winnerSupplierId) : null,
    ]);
    const winner: PublicSupplier | null = supplier ? {
      id: supplier.id, name: supplier.name, tradeName: supplier.tradeName, documentType: supplier.documentType,
      document: supplier.documentType === "CPF" ? `${supplier.document.slice(0, 3)}.***.***-**` : supplier.document,
    } : null;
    return { tender, attachments, timeline, contracts: contracts.items, winner };
  }
  async createTender(input: TenderInput, docs: SavedDocument[], actor: Actor): Promise<TenderDetail> {
    const id = randomUUID();
    const result = await this.sql.lockedWrite(`WITH created AS (
      INSERT INTO procurement_tenders(id,data) VALUES($1::uuid,$2::jsonb) RETURNING *
    ), docs AS (
      INSERT INTO procurement_attachments(id,tender_id,data,object_path)
      SELECT (d->>'id')::uuid,c.id,d->'data',d->>'objectPath' FROM created c CROSS JOIN jsonb_array_elements($3::jsonb) d RETURNING *
    ), logged AS (
      INSERT INTO procurement_events(${auditColumns})
      SELECT $4::uuid,c.id,NULL::uuid,NULL::uuid,$5,$6,'tender.created','Licitação cadastrada com situação Em andamento','',NULL::jsonb,to_jsonb(c) FROM created c
      UNION ALL
      SELECT gen_random_uuid(),d.tender_id,NULL::uuid,NULL::uuid,$5,$6,'attachment.added','Documento incluído: ' || (d.data->>'type') || ' — ' || (d.data->>'fileName'),'',NULL::jsonb,to_jsonb(d)-'object_path' FROM docs d RETURNING id
    ) ${envelope("SELECT jsonb_build_object('id',id::text) AS record FROM created")}`, [
      id, JSON.stringify(repairProcurementText(input)), JSON.stringify(docs.map(({ objectPath, id: docId, contractId: _contract, ...data }) => ({
        id: docId, objectPath, data,
      }))), randomUUID(), actor.id, actor.name,
    ]);
    if (procurementRecords<{ id: string }>(result)[0]?.id !== id) throw new Error("O banco não confirmou a criação da licitação.");
    const detail = await this.detail(id);
    if (!detail) throw new Error("A licitação salva não pôde ser recarregada.");
    return detail;
  }
  private async update(table: Table, id: string, version: number, actor: Actor, action: string, summary: string, reason: string,
    assignments: string, values: unknown[], extraCondition = "TRUE"): Promise<void> {
    const tenderId = table === "procurement_tenders" ? "c.id" : table === "procurement_suppliers" ? "NULL" : "c.tender_id";
    const supplierId = table === "procurement_suppliers" ? "c.id" : table === "procurement_tenders" ? "c.winner_supplier_id" : table === "procurement_contracts" ? "c.supplier_id" : "NULL";
    const contractId = table === "procurement_contracts" ? "c.id" : table === "procurement_attachments" ? "c.contract_id" : "NULL";
    const updatedAt = table === "procurement_attachments" ? "" : ",updated_at=now()";
    const result = await this.sql.lockedWrite(`WITH previous AS MATERIALIZED (
      SELECT * FROM ${table} WHERE id=$1::uuid AND version=$2::integer AND (${extraCondition})
    ), changed AS (
      UPDATE ${table} t SET ${assignments},version=t.version+1${updatedAt} FROM previous p WHERE t.id=p.id RETURNING t.*
    ), logged AS (
      INSERT INTO procurement_events(${auditColumns})
      SELECT $8::uuid,${tenderId},${supplierId},${contractId},$3,$4,$5,$6,$7,to_jsonb(p)-'object_path',to_jsonb(c)-'object_path'
      FROM changed c JOIN previous p ON c.id=p.id RETURNING id
    ) ${envelope("SELECT jsonb_build_object('id',id::text) AS record FROM changed")}`,
    [id, version, actor.id, actor.name, action, summary, reason, randomUUID(), ...values]);
    if (procurementRecords<{ id: string }>(result)[0]?.id !== id)
      throw new ProcurementError(409, "O registro foi alterado por outra pessoa ou não atende às condições desta ação. Atualize a página antes de continuar.");
  }
  async updateTender(id: string, version: number, input: TenderInput, actor: Actor, reason: string) {
    await this.update("procurement_tenders", id, version, actor, "tender.updated", "Dados da licitação atualizados", reason, "data=$9::jsonb", [JSON.stringify(repairProcurementText(input))]);
    return this.detail(id);
  }
  async changeStatus(id: string, version: number, status: TenderStatus, actor: Actor, reason: string) {
    await this.update("procurement_tenders", id, version, actor, "tender.status_changed", `Situação alterada para ${status}`, reason, "status=$9", [status]);
    return this.detail(id);
  }
  async deleteTender(id: string, version: number, actor: Actor, reason: string): Promise<void> {
    const result = await this.sql.lockedWrite(`WITH previous AS MATERIALIZED (
      SELECT t.* FROM procurement_tenders t
      WHERE t.id=$1::uuid AND t.version=$2::integer AND t.data->>'deletedAt' IS NULL
        AND NOT EXISTS(SELECT 1 FROM procurement_contracts c WHERE c.tender_id=t.id)
    ), changed AS (
      UPDATE procurement_tenders t
      SET data=t.data || jsonb_build_object('deletedAt',now()),
          version=t.version+1,updated_at=now()
      FROM previous p WHERE t.id=p.id
      RETURNING t.*,p.data AS previous_data,p.status AS previous_status,p.version AS previous_version
    ), logged AS (
      INSERT INTO procurement_events(${auditColumns})
      SELECT $3::uuid,c.id,NULL::uuid,NULL::uuid,$4,$5,'tender.deleted',
        'Licitação removida das listagens públicas e administrativas',$6,
        jsonb_build_object('data',c.previous_data,'status',c.previous_status,'version',c.previous_version),
        jsonb_build_object('data',c.data,'status',c.status,'version',c.version)
      FROM changed c RETURNING id
    ) ${envelope("SELECT jsonb_build_object('id',id::text) AS record FROM changed")}`,
    [id, version, randomUUID(), actor.id, actor.name, reason]);
    if (procurementRecords<{ id: string }>(result)[0]?.id !== id) {
      const current = await this.tender(id);
      if (!current) throw new ProcurementError(404, "Licitação não encontrada.");
      const linkedContracts = await this.contracts({ tenderId: id, page: 1, pageSize: 1 });
      if (linkedContracts.total)
        throw new ProcurementError(409, "Esta licitação possui contrato vinculado e não pode ser excluída.");
      throw new ProcurementError(409, "A licitação foi alterada por outra pessoa. Atualize a página e tente novamente.");
    }
  }
  async award(id: string, version: number, supplierId: string, actor: Actor, reason: string) {
    await this.update("procurement_tenders", id, version, actor, "tender.winner_linked", "Fornecedor vencedor vinculado à licitação", reason,
      "winner_supplier_id=$9::uuid", [supplierId, JSON.stringify(awardStatuses)],
      `status IN (SELECT jsonb_array_elements_text($10::jsonb))
      AND EXISTS(SELECT 1 FROM procurement_suppliers s WHERE s.id=$9::uuid AND (s.data->>'active')::boolean)
      AND NOT EXISTS(SELECT 1 FROM procurement_contracts c WHERE c.tender_id=$1::uuid)`);
    return this.detail(id);
  }
  async createSupplier(input: SupplierInput, actor: Actor): Promise<Supplier> {
    const id = randomUUID();
    const result = await this.sql.lockedWrite(`WITH created AS (
      INSERT INTO procurement_suppliers(id,data) VALUES($1::uuid,$2::jsonb) RETURNING *
    ), logged AS (
      INSERT INTO procurement_events(${auditColumns}) SELECT $3::uuid,NULL,c.id,NULL,$4,$5,'supplier.created','Fornecedor cadastrado','',NULL,to_jsonb(c) FROM created c RETURNING id
    ) ${envelope(`SELECT ${supplierProjection("c")} AS record FROM created c`)}`, [id, JSON.stringify(input), randomUUID(), actor.id, actor.name]);
    const supplier = procurementRecords<Supplier>(result)[0];
    if (!supplier) throw new Error("O banco não confirmou o fornecedor.");
    return supplier;
  }
  async updateSupplier(id: string, version: number, input: SupplierInput, actor: Actor, reason: string) {
    await this.update("procurement_suppliers", id, version, actor, "supplier.updated",
      input.active ? "Cadastro do fornecedor atualizado" : "Fornecedor inativado", reason, "data=$9::jsonb", [JSON.stringify(input)]);
    return this.supplier(id);
  }
  async createContract(input: ContractInput, actor: Actor): Promise<Contract> {
    const { tenderId, supplierId, ...data } = input, id = randomUUID();
    const result = await this.sql.lockedWrite(`WITH eligible AS MATERIALIZED (
      SELECT t.id FROM procurement_tenders t JOIN procurement_suppliers s ON s.id=t.winner_supplier_id
      WHERE t.id=$2::uuid AND t.winner_supplier_id=$3::uuid AND (s.data->>'active')::boolean
      AND t.status IN (SELECT jsonb_array_elements_text($8::jsonb))
    ), created AS (
      INSERT INTO procurement_contracts(id,tender_id,supplier_id,data) SELECT $1::uuid,e.id,$3::uuid,$4::jsonb FROM eligible e RETURNING *
    ), logged AS (
      INSERT INTO procurement_events(${auditColumns}) SELECT $5::uuid,c.tender_id,c.supplier_id,c.id,$6,$7,'contract.created','Contrato ' || (c.data->>'number') || ' vinculado à licitação','',NULL,to_jsonb(c) FROM created c RETURNING id
    ) ${envelope("SELECT jsonb_build_object('id',id::text) AS record FROM created")}`, [
      id, tenderId, supplierId, JSON.stringify(data), randomUUID(), actor.id, actor.name, JSON.stringify(awardStatuses),
    ]);
    if (procurementRecords<{ id: string }>(result)[0]?.id !== id)
      throw new ProcurementError(409, "Vincule um fornecedor ativo como vencedor de uma licitação adjudicada, homologada ou concluída antes de cadastrar o contrato.");
    const contract = await this.contract(id);
    if (!contract) throw new Error("O contrato salvo não pôde ser recarregado.");
    return contract;
  }
  async updateContract(id: string, version: number, input: ContractInput, actor: Actor, reason: string) {
    const { tenderId, supplierId, ...data } = input;
    await this.update("procurement_contracts", id, version, actor, "contract.updated", "Contrato e vigência atualizados", reason,
      "data=$9::jsonb", [JSON.stringify(data), tenderId, supplierId], `tender_id=$10::uuid AND supplier_id=$11::uuid
      AND (NOT EXISTS(SELECT 1 FROM procurement_contract_amendments a WHERE a.contract_id=procurement_contracts.id)
        OR (data->>'value'=$9::jsonb->>'value' AND data->>'endDate'=$9::jsonb->>'endDate'
          AND data->>'startDate'=$9::jsonb->>'startDate' AND data->>'signatureDate'=$9::jsonb->>'signatureDate'))`);
    return this.contract(id);
  }
  async addAttachment(tenderId: string, doc: SavedDocument, actor: Actor): Promise<ProcurementAttachment> {
    const { id, objectPath, contractId, ...data } = doc;
    const result = await this.sql.lockedWrite(`WITH created AS (
      INSERT INTO procurement_attachments(id,tender_id,contract_id,data,object_path)
      SELECT $1::uuid,t.id,NULLIF($3::text,'')::uuid,$4::jsonb,$5 FROM procurement_tenders t WHERE t.id=$2::uuid
      AND ($3::text='' OR EXISTS(SELECT 1 FROM procurement_contracts c WHERE c.id=NULLIF($3::text,'')::uuid AND c.tender_id=t.id)) RETURNING *
    ), logged AS (
      INSERT INTO procurement_events(${auditColumns}) SELECT $6::uuid,c.tender_id,NULL,c.contract_id,$7,$8,'attachment.added','Documento incluído: ' || (c.data->>'type') || ' — ' || (c.data->>'fileName'),'',NULL,to_jsonb(c)-'object_path' FROM created c RETURNING id
    ) ${envelope(`SELECT ${attachmentProjection("c")} AS record FROM created c`)}`, [
      id, tenderId, contractId, JSON.stringify(data), objectPath, randomUUID(), actor.id, actor.name,
    ]);
    const attachment = procurementRecords<ProcurementAttachment>(result)[0];
    if (!attachment) throw new ProcurementError(409, "A licitação não existe ou o contrato não pertence a este processo.");
    return attachment;
  }
  async editAttachment(id: string, version: number, input: AttachmentInput, actor: Actor, reason: string) {
    const { contractId, ...data } = input;
    await this.update("procurement_attachments", id, version, actor, "attachment.updated", "Identificação do documento atualizada", reason,
      "data=t.data || $9::jsonb,contract_id=NULLIF($10::text,'')::uuid", [JSON.stringify(data), contractId],
      `withdrawn_at IS NULL AND ($10::text='' OR EXISTS(SELECT 1 FROM procurement_contracts c WHERE c.id=NULLIF($10::text,'')::uuid AND c.tender_id=procurement_attachments.tender_id))
      AND (NOT EXISTS(SELECT 1 FROM procurement_contract_amendments a WHERE a.data->'attachmentIds' ? procurement_attachments.id::text)
        OR (contract_id=NULLIF($10::text,'')::uuid AND $9::jsonb->>'type'='Aditivo'))`);
    const attachment = await this.attachment(id);
    if (!attachment) throw new Error("Documento não encontrado após alteração.");
    const { objectPath: _path, ...safe } = attachment;
    return safe;
  }
  async withdrawAttachment(id: string, version: number, actor: Actor, reason: string) {
    await this.update("procurement_attachments", id, version, actor, "attachment.withdrawn", "Documento retirado; original preservado para consulta ao histórico", reason,
      "withdrawn_at=now(),withdrawal_reason=$7", [], "withdrawn_at IS NULL");
    const attachment = await this.attachment(id);
    if (!attachment) throw new Error("Documento não encontrado após retirada.");
    const { objectPath: _path, ...safe } = attachment;
    return safe;
  }
}
