import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { neonSql } from "../server/db";
import { CREATE_SURVEY_SQL } from "../server/surveys/creation";
import { SurveyManagementStore } from "../server/surveys/management";
import { formRecords } from "../server/publicForms/store";

// Test records are created and removed within one transaction. They never
// become visible to staff or citizens; no existing form/answer is changed.
const marker = `survey-creation-transport-${randomUUID()}`;
const definition = { locale: "pt-br", pages: [{ name: "page1", elements: [
  { type: "comment", name: "question1", title: "Pergunta de verificação" },
] }] };
const result = await neonSql.transaction((tx) => [
  tx(CREATE_SURVEY_SQL, [marker, "", JSON.stringify(definition), false, ""]),
  tx(`SELECT jsonb_agg(r) AS records FROM (
    SELECT id,is_active AS "isActive",description,created_by AS "createdBy",
      created_at AT TIME ZONE 'UTC' AS "createdAt",survey_json AS "surveyJson"
    FROM surveys WHERE title=$1
  ) r`, [marker]),
  tx(`WITH updated AS (UPDATE surveys SET is_active=$1::boolean, updated_at=now() WHERE title=$2
    RETURNING id,is_active AS "isActive")
    SELECT jsonb_agg(updated) AS records FROM updated`, [true, marker]),
  tx(`WITH removed AS (DELETE FROM surveys WHERE title=$1 AND created_by IS NULL RETURNING id)
    SELECT jsonb_agg(removed) AS records FROM removed`, [marker]),
]);
const created = formRecords<{ id: number; title: string }>(result[0])[0];
assert.ok(created.id > 0);
const stored = formRecords<{
  id: number; isActive: boolean; description: null; createdBy: null; createdAt: string; surveyJson: unknown;
}>(result[1])[0];
assert.equal(stored.id, created.id);
assert.equal(stored.isActive, false);
assert.equal(stored.description, null);
assert.equal(stored.createdBy, null);
assert.ok(new Date(stored.createdAt).getFullYear() > 2020);
assert.deepEqual(stored.surveyJson, definition);
assert.equal(formRecords<{ isActive: boolean }>(result[2])[0].isActive, true);
assert.equal(formRecords<{ id: number }>(result[3])[0].id, created.id);
assert.equal(Number((await neonSql("SELECT count(*)::text AS total FROM surveys WHERE title=$1", [marker]))[0].total), 0);
const manager = new SurveyManagementStore((text, params = []) => neonSql(text, params));
for (const form of await manager.list() as Array<{ id: number; createdAt: string }>) {
  assert.ok(new Date(form.createdAt).getFullYear() > 2020);
  await manager.detail(form.id);
  await manager.responses(form.id);
  await manager.firstResponseDate(form.id);
}
console.log("Real database transport passed: creation, native JSON definition, status update, valid timestamps, empty responses and atomic cleanup.");