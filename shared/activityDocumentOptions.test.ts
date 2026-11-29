import assert from "node:assert/strict";
import { test } from "node:test";
import { comparePortugueseAlphabetically } from "./activityDocumentOptions";
import { insertActivityDocumentSettingSchema } from "./schema";

test("orders activity and document types alphabetically in Brazilian Portuguese", () => {
  const values = ["Requerimento", "Indicação", "Ata", "Moção", "Projeto de Lei"];
  assert.deepEqual(values.sort(comparePortugueseAlphabetically), [
    "Ata",
    "Indicação",
    "Moção",
    "Projeto de Lei",
    "Requerimento",
  ]);
});

test("places a newly added type at its alphabetical position", () => {
  const values = ["Pauta", "Projeto de Lei", "Ata"];
  values.push("Decreto Legislativo");
  assert.deepEqual(values.sort(comparePortugueseAlphabetically), [
    "Ata",
    "Decreto Legislativo",
    "Pauta",
    "Projeto de Lei",
  ]);
});

test("allows document categories in settings but not activity categories", () => {
  const category = { settingType: "category", value: "Concurso", sortOrder: 1 };
  assert.equal(insertActivityDocumentSettingSchema.safeParse({ ...category, module: "document" }).success, true);
  assert.equal(insertActivityDocumentSettingSchema.safeParse({ ...category, module: "activity" }).success, false);
});
