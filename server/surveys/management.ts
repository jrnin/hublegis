import type { RequestHandler } from "express";
import { z } from "zod";
import { formRecords, type FormSql } from "../publicForms/store";

const envelope = (select: string) => `SELECT COALESCE(jsonb_agg(records), '[]'::jsonb) AS records FROM (${select}) records`;
const metadata = `s.id, s.title, s.description, s.is_active AS "isActive",
  s.created_at AT TIME ZONE 'UTC' AS "createdAt",
  jsonb_build_object('name', u.name) AS "createdByUser"`;

export class SurveyManagementStore {
  constructor(private readonly sql: FormSql) {}
  async list() {
    return formRecords(await this.sql(envelope(`SELECT ${metadata},
      (SELECT count(*) FROM survey_responses r WHERE r.survey_id=s.id) AS "responseCount"
      FROM surveys s LEFT JOIN users u ON u.id=s.created_by ORDER BY s.created_at DESC, s.id DESC`)));
  }
  async detail(id: number) {
    return formRecords(await this.sql(envelope(`SELECT ${metadata}, s.survey_json AS "surveyJson"
      FROM surveys s LEFT JOIN users u ON u.id=s.created_by WHERE s.id=$1::integer`), [id]))[0] ?? null;
  }
  async responses(id: number) {
    return formRecords(await this.sql(envelope(`SELECT id, respostas, ip_address AS "ipAddress",
      user_agent AS "userAgent", data_submissao AT TIME ZONE 'UTC' AS "dataSubmissao"
      FROM survey_responses WHERE survey_id=$1::integer ORDER BY data_submissao DESC, id DESC`), [id]));
  }
  async firstResponseDate(id: number): Promise<string | null> {
    const rows = formRecords<{ date: string | null }>(await this.sql(envelope(
      `SELECT min(data_submissao AT TIME ZONE 'UTC') AS date FROM survey_responses WHERE survey_id=$1::integer`,
    ), [id]));
    return rows[0].date;
  }
  async setStatus(id: number, active: boolean) {
    return formRecords<{ id: number; isActive: boolean }>(await this.sql(`WITH updated AS (
      UPDATE surveys SET is_active=$2::boolean, updated_at=now() WHERE id=$1::integer
      RETURNING id, is_active AS "isActive"
    ) ${envelope("SELECT * FROM updated")}`, [id, active]))[0] ?? null;
  }
}

export function surveyStatusHandler(store: SurveyManagementStore): RequestHandler {
  return async (req, res) => {
    const id = z.coerce.number().int().positive().max(2147483647).safeParse(req.params.id);
    const body = z.object({ isActive: z.boolean() }).strict().safeParse(req.body);
    if (!id.success || !body.success) {
      res.status(400).json({ message: "Confira o formulário e o status informado." });
      return;
    }
    try {
      const updated = await store.setStatus(id.data, body.data.isActive);
      if (!updated) { res.status(404).json({ message: "Formulário não encontrado." }); return; }
      res.json(updated);
    } catch (error) {
      console.error("Erro ao alterar status do formulário:", error);
      res.status(500).json({ message: "Não foi possível alterar o status. Tente novamente." });
    }
  };
}