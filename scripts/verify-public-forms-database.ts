import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { neonSql } from "../server/db";
import { PublicFormsStore, formRecords } from "../server/publicForms/store";

// Verify the actual application SQL transport without publishing a test form:
// the temporary form and response are created and deleted in one transaction.
const store = new PublicFormsStore((text, params = []) => neonSql(text, params));
const listed = await store.list();
for (const form of listed) {
  assert.deepEqual(Object.keys(form).sort(), ["description", "id", "title"]);
  assert.ok((await store.detail(form.id))?.surveyJson);
}
const marker = `public-form-transport-check-${randomUUID()}`;
const id = Number((await neonSql("SELECT nextval(pg_get_serial_sequence('surveys','id')) AS id"))[0].id);
assert.ok(Number.isInteger(id) && id > 0);
let captured: { text: string; params: unknown[] } | undefined;
await new PublicFormsStore(async (text, params = []) => {
  captured = { text, params };
  return [{ records: [{ id: 1 }] }];
}).saveResponse(id, { verificacao: "Resposta temporária de teste" }, "127.0.0.1", "transport-fixture");
assert.ok(captured);
const define = { elements: [{ type: "text", name: "verificacao", isRequired: true }] };
const results = await neonSql.transaction((tx) => [
  tx(`WITH created AS (
    INSERT INTO surveys(id,title,survey_json,is_active) VALUES($1::integer,$2,$3::jsonb,true) RETURNING id
  ) SELECT jsonb_agg(created) AS records FROM created`, [id, marker, JSON.stringify(define)]),
  tx(captured!.text, captured!.params),
  tx(`WITH removed AS (DELETE FROM survey_responses WHERE survey_id=$1::integer RETURNING id)
    SELECT COALESCE(jsonb_agg(removed),'[]'::jsonb) AS records FROM removed`, [id]),
  tx(`WITH removed AS (DELETE FROM surveys WHERE id=$1::integer AND title=$2 RETURNING id)
    SELECT COALESCE(jsonb_agg(removed),'[]'::jsonb) AS records FROM removed`, [id, marker]),
]);
assert.equal(formRecords<{ id: number }>(results[0])[0].id, id);
assert.ok(Number.isInteger(formRecords<{ id: number }>(results[1])[0].id));
assert.equal(formRecords(results[2]).length, 1);
assert.equal(formRecords<{ id: number }>(results[3])[0].id, id);
const checks = (await neonSql(`SELECT jsonb_build_object(
  'forms', (SELECT count(*) FROM surveys WHERE id=$1::integer),
  'responses', (SELECT count(*) FROM survey_responses WHERE survey_id=$1::integer)
) AS checks`, [id]))[0].checks;
assert.deepEqual(checks, { forms: 0, responses: 0 });
console.log("Real database transport passed: active forms and legacy definitions, response insert and cleanup in one transaction; no test form was published.");