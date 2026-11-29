import { Model } from "survey-core";

export type PublicForm = { id: number; title: string; description: string | null };
export type PublicFormDetail = PublicForm & { surveyJson: Record<string, unknown> };
export type FormSql = (text: string, params?: unknown[]) => Promise<unknown>;
const metadata = "id, title, NULLIF(description, '') AS description";
const envelope = (source: string) => `SELECT COALESCE(jsonb_agg(records), '[]'::jsonb) AS records FROM (${source}) records`;

export function formRecords<T>(result: unknown): T[] {
  if (!Array.isArray(result) || result.length !== 1 || !result[0] ||
      typeof result[0] !== "object" || !Array.isArray(result[0].records)) {
    throw new Error("Resposta inválida do banco de formulários.");
  }
  return result[0].records as T[];
}

export function formDefinition(raw: unknown): Record<string, unknown> {
  // Legacy imports stored JSON text inside the JSONB column.
  const value = typeof raw === "string" ? JSON.parse(raw) : raw;
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Definição de formulário inválida.");
  }
  const model = new Model(value);
  if (!model.getAllQuestions().length) throw new Error("O formulário não contém perguntas.");
  model.dispose();
  return value as Record<string, unknown>;
}

export class PublicFormsStore {
  constructor(private readonly sql: FormSql) {}

  async list(): Promise<PublicForm[]> {
    return formRecords(await this.sql(envelope(
      `SELECT ${metadata} FROM surveys WHERE is_active IS TRUE ORDER BY created_at DESC, id DESC`,
    )));
  }

  async detail(id: number): Promise<PublicFormDetail | null> {
    const row = formRecords<PublicForm & { surveyJson: unknown }>(await this.sql(envelope(
      `SELECT ${metadata}, survey_json AS "surveyJson" FROM surveys WHERE id = $1::integer AND is_active IS TRUE`,
    ), [id]))[0];
    return row ? { ...row, surveyJson: formDefinition(row.surveyJson) } : null;
  }

  async saveResponse(id: number, respostas: Record<string, unknown>, ip: string, userAgent: string): Promise<boolean> {
    // Recheck active state at the write boundary. The row lock prevents a
    // simultaneous deactivation from admitting a new answer after closure.
    const rows = formRecords<{ id: number }>(await this.sql(`WITH target AS MATERIALIZED (
      SELECT id FROM surveys WHERE id = $1::integer AND is_active IS TRUE FOR SHARE
    ), saved AS (
      INSERT INTO survey_responses(survey_id, respostas, ip_address, user_agent)
      SELECT id, $2::jsonb, $3::varchar, $4::text FROM target RETURNING id
    ) ${envelope("SELECT id FROM saved")}`, [id, JSON.stringify(respostas), ip, userAgent]));
    return rows.length === 1 && Number.isInteger(rows[0].id);
  }
}