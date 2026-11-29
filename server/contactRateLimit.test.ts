import assert from "node:assert/strict";
import test from "node:test";
import express from "express";
import { createContactRateLimit } from "./contactRateLimit";

test("public contact rate limit blocks excess submissions before email handling and resets after its window", async () => {
  const app = express();
  app.set("trust proxy", 1);
  let acceptedSubmissions = 0;
  app.post("/api/public/contato", createContactRateLimit({ maxRequests: 2, windowMs: 100 }), (_req, res) => {
    acceptedSubmissions += 1;
    res.json({ success: true });
  });

  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address() as { port: number };
  const submit = (ip: string) => fetch(`http://127.0.0.1:${address.port}/api/public/contato`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Forwarded-For": ip },
    body: "{}",
  });

  try {
    assert.equal((await submit("198.51.100.10")).status, 200);
    assert.equal((await submit("198.51.100.10")).status, 200);

    const limited = await submit("198.51.100.10");
    assert.equal(limited.status, 429);
    assert.match(limited.headers.get("retry-after") ?? "", /^\d+$/);
    assert.deepEqual(await limited.json(), {
      success: false,
      message: "Limite de envios excedido. Tente novamente em alguns minutos.",
    });
    assert.equal(acceptedSubmissions, 2, "blocked submissions must not reach the email handler");

    assert.equal((await submit("198.51.100.11")).status, 200, "limits are independent per IP");
    await new Promise((resolve) => setTimeout(resolve, 120));
    assert.equal((await submit("198.51.100.10")).status, 200, "the limit resets after the window");
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

test("contact rate limit rejects invalid configuration", () => {
  assert.throws(() => createContactRateLimit({ maxRequests: 0, windowMs: 1000 }), /Configuração inválida/);
  assert.throws(() => createContactRateLimit({ maxRequests: 1, windowMs: 0 }), /Configuração inválida/);
});
