import type { BulkModule, BulkRecord } from "@shared/bulkRecords";

export type SavedRow = { id: number; number: number; fileName: string; filePath: string };
export type StoredInput = BulkRecord & { filePath: string; fileName: string; fileType: string };
export type BulkSql = {
  query(text: string, params?: unknown[]): Promise<Record<string, unknown>[]>;
  lockedWrite(text: string, params: unknown[]): Promise<Record<string, unknown>[]>;
};
export class BulkError extends Error {
  constructor(message: string, public status = 400, public issues: Array<{ index: number; message: string }> = []) { super(message); }
}
function records<T>(rows: Record<string, unknown>[]): T[] {
  let value = rows[0]?.records;
  if (typeof value === "string") value = JSON.parse(value);
  if (!Array.isArray(value)) throw new Error("Invalid database response");
  return value as T[];
}
const table = (module: BulkModule) => module === "activity" ? "legislative_activities" : "documents";
const numberColumn = (module: BulkModule) => module === "activity" ? "activity_number" : "document_number";

// All mutable lookup/reference choices are revalidated inside the atomic write.
function inputSql(module: BulkModule) {
  const checks = [
    ...[["type", "type"], ["status", "status"], ["exercicio", "exercise"]].map(([field, setting]) =>
      `EXISTS(SELECT 1 FROM activity_document_settings s WHERE s.module='${module}' AND s.setting_type='${setting}' AND s.value=x."${field}")`),
    ...(module === "document" ? [
      `(NULLIF(trim(x."category"),'') IS NULL OR EXISTS(SELECT 1 FROM activity_document_settings s WHERE s.module='document' AND s.setting_type='category' AND s.value=x."category"))`,
    ] : []),
    `(x."eventId" IS NULL OR EXISTS(SELECT 1 FROM events e WHERE e.id=x."eventId"))`,
    ...(module === "activity" ? [
      `NOT EXISTS(SELECT 1 FROM jsonb_array_elements_text(x."authorIds") a(id) WHERE NOT EXISTS(SELECT 1 FROM users u WHERE u.id=a.id AND u.role IN ('councilor','executive')))`,
    ] : [
      `(x."activityId" IS NULL OR EXISTS(SELECT 1 FROM legislative_activities a WHERE a.id=x."activityId"))`,
      `(x."parentDocumentId" IS NULL OR EXISTS(SELECT 1 FROM documents d WHERE d.id=x."parentDocumentId"))`,
    ]),
  ];
  return `input AS MATERIALIZED (
    SELECT x.*,(${checks.join(" AND ")}) AS valid
    FROM jsonb_to_recordset($1::jsonb) x("number" integer,"date" text,"type" text,
      "description" text,"status" text,"exercicio" text,"eventId" integer,
      "authorType" text,"activityId" integer,"parentDocumentId" integer,
      "authorIds" jsonb,"regimeTramitacao" text,"approvalType" text,"category" text,
      "filePath" text,"fileName" text,"fileType" text))`;
}

export class BulkStore {
  constructor(private sql: BulkSql) {}
  async role(actor: string) {
    return records<{ role: string }>(await this.sql.query(`
      SELECT COALESCE(jsonb_agg(jsonb_build_object('role',role)),'[]'::jsonb) AS records FROM users WHERE id=$1`, [actor]))[0]?.role;
  }
  async settings(module: BulkModule) {
    return records<{ value: string; settingType: string }>(await this.sql.query(`
      SELECT COALESCE(jsonb_agg(jsonb_build_object('value',value,'settingType',setting_type)), '[]'::jsonb) AS records
      FROM activity_document_settings WHERE module=$1`, [module]));
  }
  async validate(module: BulkModule, items: BulkRecord[]) {
    const invalid = records<{ index: number }>(await this.sql.query(`
      WITH ${inputSql(module)}
      SELECT COALESCE(jsonb_agg(jsonb_build_object('index',ordinal-1)), '[]'::jsonb) AS records
      FROM (SELECT valid,row_number() OVER() AS ordinal FROM input) q WHERE NOT valid`, [JSON.stringify(items)]));
    if (invalid.length) throw new BulkError("Confira as opções cadastradas, os autores e os vínculos dos arquivos.", 400,
      invalid.map((item) => ({ index: item.index, message: "Opção ou vínculo inválido ou removido das configurações." })));
  }
  async existing(module: BulkModule, prefix: string) {
    return records<SavedRow>(await this.sql.query(`
      SELECT COALESCE(jsonb_agg(jsonb_build_object('id',id,'number',${numberColumn(module)},
        'fileName',file_name,'filePath',file_path) ORDER BY file_path), '[]'::jsonb) AS records
      FROM ${table(module)} WHERE starts_with(file_path,$1)`, [prefix]));
  }
  match(existing: SavedRow[], leaves: string[]) {
    if (!existing.length) return false;
    const actual = existing.map((item) => item.filePath.slice(item.filePath.lastIndexOf("/") + 1)).sort();
    if (actual.length !== leaves.length || actual.some((name, index) => name !== [...leaves].sort()[index]))
      throw new BulkError("Este lote já foi salvo com outras informações. Confira a relação antes de iniciar um novo lote.", 409);
    return true;
  }
  async save(module: BulkModule, items: StoredInput[], prefix: string) {
    const existing = `existing AS MATERIALIZED (
      SELECT id,${numberColumn(module)} AS number,file_name AS "fileName",file_path AS "filePath"
      FROM ${table(module)} WHERE starts_with(file_path,$2))`;
    const guard = "NOT EXISTS(SELECT 1 FROM existing) AND NOT EXISTS(SELECT 1 FROM input WHERE NOT valid)";
    const insertion = module === "activity" ? `
      inserted AS (
        INSERT INTO legislative_activities(activity_number,activity_date,activity_type,description,
          situacao,exercicio,event_id,regime_tramitacao,approval_type,file_path,file_name,file_type)
        SELECT "number","date"::date+time '12:00',"type","description","status","exercicio",
          "eventId","regimeTramitacao","approvalType","filePath","fileName","fileType"
        FROM input WHERE ${guard}
        RETURNING id,activity_number AS number,file_name AS "fileName",file_path AS "filePath"
      ), authors AS (
        INSERT INTO legislative_activities_authors(activity_id,user_id)
        SELECT saved.id,a.id FROM inserted saved JOIN input i ON saved."filePath"=i."filePath"
        CROSS JOIN LATERAL jsonb_array_elements_text(i."authorIds") a(id) RETURNING activity_id
      )` : `
      numbered AS (
        SELECT i.*,COALESCE(i."number",
          GREATEST(COALESCE((SELECT max(d.document_number) FROM documents d
            WHERE extract(year FROM d.document_date)=extract(year FROM i."date"::date)),0),
            COALESCE((SELECT max(other."number") FROM input other
              WHERE extract(year FROM other."date"::date)=extract(year FROM i."date"::date)),0))
          + count(*) FILTER(WHERE i."number" IS NULL)
            OVER(PARTITION BY extract(year FROM i."date"::date) ORDER BY i."filePath")) AS assigned_number
        FROM input i
      ), inserted AS (
        INSERT INTO documents(document_number,document_date,document_type,category,description,status,exercicio,
          author_type,activity_id,event_id,parent_document_id,file_path,file_name,file_type)
        SELECT assigned_number::integer,"date"::date+time '12:00',"type",NULLIF(trim("category"),''),"description","status","exercicio",
          "authorType","activityId","eventId","parentDocumentId","filePath","fileName","fileType"
        FROM numbered WHERE ${guard}
        RETURNING id,document_number AS number,file_name AS "fileName",file_path AS "filePath"
      )`;
    const result = records<SavedRow>(await this.sql.lockedWrite(`
      WITH ${inputSql(module)},${existing},${insertion},
      result AS (SELECT * FROM existing UNION ALL SELECT * FROM inserted)
      SELECT COALESCE(jsonb_agg(result ORDER BY result."filePath"),'[]'::jsonb) AS records FROM result`,
    [JSON.stringify(items), prefix]));
    if (!result.length) throw new BulkError("As configurações ou vínculos mudaram. Revise o lote e tente novamente.", 409);
    this.match(result, items.map((item) => item.filePath.slice(item.filePath.lastIndexOf("/") + 1)));
    return result;
  }
}
