import assert from "node:assert/strict";
import test from "node:test";
import { getPublicActivityVoteNames } from "./publicActivityVotes";

test("public vote lists expose only councilor names grouped by direction", () => {
  const result = getPublicActivityVoteNames([
    {
      vote: true,
      user: { name: "  Ana Vereadora  " },
      comment: "internal comment",
      email: "ana@example.test",
    } as any,
    { vote: false, user: { name: "Bruno Vereador" } },
    { vote: true, user: { name: " " } },
    { vote: false, user: null },
  ]);

  assert.deepEqual(result, {
    approveVoters: ["Ana Vereadora"],
    rejectVoters: ["Bruno Vereador"],
  });
});
