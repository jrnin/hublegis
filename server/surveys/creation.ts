import type { RequestHandler } from "express";
import { Model } from "survey-core";
import { z } from "zod";
import { formRecords, type FormSql } from "../publicForms/store";

const questionTypes = ["text", "comment", "radiogroup", "checkbox", "dropdown", "boolean", "rating"] as const;
const choices = z.array(z.object({
  value: z.string().trim().min(1).max(512),
  text: z.string().trim().min(1).max(512),
}).strict()).max(100);
const question = z.object({
  type: z.enum(questionTypes),
  name: z.string().regex(/^[A-Za-z][A-Za-z0-9_]*$/).max(100),
  title: z.string().trim().min(1).max(1000),
  isRequired: z.boolean().optional(),
  inputType: z.enum(["text", "email", "number", "date"]).optional(),
  choices: choices.optional(),
}).strict().superRefine((value, context) => {
  if (["radiogroup", "checkbox", "dropdown"].includes(value.type) &&
      (!value.choices || value.choices.length < 2 ||
       new Set(value.choices.map((item) => item.value)).size !== value.choices.length)) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: "Inclua pelo menos duas alternativas diferentes.", path: ["choices"] });
  }
});
export const surveyCreationSchema = z.object({
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(2000),
  isActive: z.boolean(),
  surveyJson: z.object({
    title: z.string().optional(),
    description: z.string().nullable().optional(),
    locale: z.literal("pt-br").optional(),
    pages: z.array(z.object({
      name: z.string().min(1).max(100),
      elements: z.array(question).min(1).max(100),
    }).strict()).min(1).max(20),
  }).strict(),
}).strict().superRefine((value, context) => {
  const questions = value.surveyJson.pages.flatMap((page) => page.elements);
  if (questions.length > 100 || new Set(questions.map((item) => item.name)).size !== questions.length) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: "Use até 100 perguntas com identificadores únicos.", path: ["surveyJson"] });
  }
});

export const CREATE_SURVEY_SQL = `WITH next_id AS MATERIALIZED (
  SELECT nextval(pg_get_serial_sequence('surveys', 'id'))::integer AS id
), inserted AS (
  INSERT INTO surveys(id, title, description, survey_json, is_active, created_by)
  SELECT id, $1::varchar, NULLIF($2::text, ''), $3::jsonb, $4::boolean, NULLIF($5::text, '')
  FROM next_id RETURNING id, title
)
SELECT COALESCE(jsonb_agg(inserted), '[]'::jsonb) AS records FROM inserted`;

export function createSurveyHandler(sql: FormSql): RequestHandler {
  return async (req, res) => {
    const input = surveyCreationSchema.safeParse(req.body);
    if (!input.success) {
      const issue = input.error.issues[0];
      res.status(400).json({ message: issue?.code === "custom" ? issue.message : "Confira o título e as perguntas do formulário." });
      return;
    }
    const surveyJson = {
      title: input.data.title, description: input.data.description,
      locale: "pt-br", pages: input.data.surveyJson.pages,
    };
    const encoded = JSON.stringify(surveyJson);
    if (Buffer.byteLength(encoded, "utf8") > 256 * 1024) {
      res.status(413).json({ message: "A configuração do formulário excede o tamanho permitido." });
      return;
    }
    try {
      const model = new Model(surveyJson);
      const count = model.getAllQuestions().length;
      model.dispose();
      if (count !== input.data.surveyJson.pages.flatMap((page) => page.elements).length) {
        res.status(400).json({ message: "Não foi possível interpretar as perguntas do formulário." });
        return;
      }
      const authenticatedUser = (req as typeof req & {
        authenticatedUser?: { id?: string; claims?: { sub?: string } };
      }).authenticatedUser;
      const createdBy = authenticatedUser?.id || authenticatedUser?.claims?.sub || "";
      const records = formRecords<{ id: number; title: string }>(await sql(CREATE_SURVEY_SQL, [
        input.data.title, input.data.description, encoded, input.data.isActive, createdBy,
      ]));
      if (records.length !== 1 || !Number.isInteger(records[0].id) || records[0].title !== input.data.title) {
        throw new Error("O banco não confirmou a criação do formulário.");
      }
      res.status(201).json({ survey: records[0] });
    } catch (error) {
      console.error("Erro ao criar formulário:", error);
      res.status(500).json({ message: "Não foi possível salvar o formulário. Tente novamente." });
    }
  };
}