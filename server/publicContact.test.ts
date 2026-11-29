import assert from "node:assert/strict";
import test from "node:test";
import express from "express";
import { registerPublicContactRoute } from "./publicContact";

test("public contact sends the message to Urânia's official recipient with its institution identification", async (t) => {
  const submittedEmails: Array<{
    to: string;
    subject: string;
    html: string;
    text: string;
  }> = [];
  const app = express();
  app.use(express.json());
  registerPublicContactRoute(app, async (email) => {
    submittedEmails.push(email);
    return true;
  });

  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  t.after(() => new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));

  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const response = await fetch(`http://127.0.0.1:${address.port}/api/public/contato`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Forwarded-For": "198.51.100.30",
    },
    body: JSON.stringify({
      nome: "Joana da Silva",
      email: "joana@example.org",
      estado: "SP",
      cidade: "Urânia",
      mensagem: "Preciso de informações sobre o atendimento.",
      to: "untrusted@example.org",
    }),
  });

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    success: true,
    message: "Mensagem enviada com sucesso!",
  });
  assert.equal(submittedEmails.length, 1, "the route should submit exactly one email");
  assert.equal(submittedEmails[0].to, "camara@cmurania.sp.gov.br");
  assert.match(submittedEmails[0].subject, /Joana da Silva/);

  for (const content of [submittedEmails[0].html, submittedEmails[0].text]) {
    assert.match(content, /Câmara Municipal de Urânia/);
    assert.match(content, /Joana da Silva/);
    assert.match(content, /Preciso de informações sobre o atendimento\./);
  }
});
