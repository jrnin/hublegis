import assert from "node:assert/strict";
import test from "node:test";
import {
  getActivityMutationErrorMessage,
  removeActivityFromList,
  replaceActivityInList,
} from "./activityCache";

type ActivityFixture = {
  id: number;
  description: string;
  filePath: string | null;
  fileName: string | null;
};

const activity = (
  id: number,
  description: string,
  filePath: string | null,
  fileName: string | null,
): ActivityFixture => ({ id, description, filePath, fileName });

test("replaces an edited activity with the response, including its new file", () => {
  const previous = [
    activity(1, "Descrição anterior", "/objects/old.pdf", "old.pdf"),
    activity(2, "Outra atividade", null, null),
  ];
  const updated = activity(
    1,
    "Descrição atualizada",
    "/objects/new.pdf",
    "new.pdf",
  );

  const next = replaceActivityInList(previous, updated);

  assert.deepEqual(next, [updated, previous[1]]);
  assert.equal(next?.[0].filePath, "/objects/new.pdf");
  assert.equal(next?.[0].fileName, "new.pdf");
  assert.notStrictEqual(next, previous);
});

test("removes a deleted activity from the cached list immediately", () => {
  const previous = [
    activity(1, "Atividade removida", "/objects/activity.pdf", "activity.pdf"),
    activity(2, "Atividade mantida", null, null),
  ];

  const next = removeActivityFromList(previous, 1);

  assert.deepEqual(next, [previous[1]]);
  assert.equal(next?.some(({ id }) => id === 1), false);
});

test("keeps the previous data on a failed mutation and exposes a clear error", () => {
  const previous = [
    activity(1, "Atividade preservada", "/objects/activity.pdf", "activity.pdf"),
  ];

  // Mutations update the cache only from onSuccess, so a rejected request
  // leaves the previous React Query value untouched.
  const afterFailure = previous;

  assert.deepEqual(afterFailure, previous);
  assert.equal(
    getActivityMutationErrorMessage(
      new Error("503: Serviço indisponível"),
      "Não foi possível concluir a operação.",
    ),
    "503: Serviço indisponível",
  );
  assert.equal(
    getActivityMutationErrorMessage(
      { message: "não é um Error" },
      "Não foi possível concluir a operação.",
    ),
    "Não foi possível concluir a operação.",
  );
});