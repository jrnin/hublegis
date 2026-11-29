import assert from "node:assert/strict";
import test from "node:test";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ErrorText } from "./shared";

Object.assign(globalThis, { React });

test("procurement dialogs display API error messages stored as strings", () => {
  const markup = renderToStaticMarkup(
    React.createElement(ErrorText, {
      error: "Esta licitação possui contrato vinculado e não pode ser excluída.",
    }),
  );
  assert.match(markup, /Esta licitação possui contrato vinculado/);
  assert.doesNotMatch(markup, /Verifique os dados informados/);
});
