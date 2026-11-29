import { PGlite } from "@electric-sql/pglite";
import { PublicFormsStore } from "./store";

export const definition = {
  elements: [{ type: "comment", name: "contribuicao", title: "Sua contribuição", isRequired: true }],
};
export async function formsFixture() {
  const pg = new PGlite();
  await pg.exec(`
    CREATE TABLE surveys (id serial PRIMARY KEY, title varchar NOT NULL, description text,
      survey_json jsonb NOT NULL, is_active boolean DEFAULT true, created_at timestamp DEFAULT now());
    CREATE TABLE survey_responses (id serial PRIMARY KEY, survey_id integer REFERENCES surveys(id) ON DELETE CASCADE,
      respostas jsonb NOT NULL, ip_address varchar, user_agent text,
      data_submissao timestamp DEFAULT now(), created_at timestamp DEFAULT now());
  `);
  for (const [title, json, active] of [
    ["Orçamento Colaborativo", definition, true],
    ["Audiência Pública", JSON.stringify(definition), true],
    ["Consulta encerrada", definition, false],
  ] as const) {
    await pg.query("INSERT INTO surveys(title, description, survey_json, is_active) VALUES($1,$2,$3::jsonb,$4)",
      [title, `Descrição de ${title}`, JSON.stringify(json), active]);
  }
  const store = new PublicFormsStore(async (text, params = []) => (await pg.query(text, params)).rows);
  return { pg, store };
}