import assert from "node:assert/strict";
import test from "node:test";
import {
  CloudflareR2EmendaAttachments,
  EmendaAttachmentError,
  validateEmendaAttachment,
  validateEmendaAttachmentSize,
} from "./attachmentFiles.ts";
import { MAX_EMENDA_ATTACHMENT_BYTES } from "../../../shared/emendas.ts";

const amendmentId = "00000000-0000-4000-8000-000000000001";

test("Emendas accepts attachments up to the exact 200 MB boundary", () => {
  assert.doesNotThrow(() => validateEmendaAttachmentSize(MAX_EMENDA_ATTACHMENT_BYTES));
  assert.throws(
    () => validateEmendaAttachmentSize(MAX_EMENDA_ATTACHMENT_BYTES + 1),
    (error) => error instanceof EmendaAttachmentError && error.status === 400,
  );
});

test("Emendas validates document extension and content, and cleans the display name", () => {
  assert.deepEqual(
    validateEmendaAttachment({
      originalname: "../../decisao\u0000.txt",
      buffer: Buffer.from("Texto público\n", "utf8"),
    }),
    { fileName: "decisao.txt", mimeType: "text/plain", sizeBytes: 15 },
  );
  assert.throws(
    () => validateEmendaAttachment({ originalname: "arquivo.exe", buffer: Buffer.from("x") }),
    (error) => error instanceof EmendaAttachmentError && error.status === 400,
  );
  assert.throws(
    () => validateEmendaAttachment({ originalname: "arquivo.pdf", buffer: Buffer.from("não é pdf") }),
    (error) => error instanceof EmendaAttachmentError && error.status === 400,
  );
});

test("R2 attachment storage checks the environment-scoped path and streams downloads", async () => {
  const calls: Array<{ method: string; endpoint: string; body?: Buffer }> = [];
  const service = new CloudflareR2EmendaAttachments(
    () => ({ accountId: "a".repeat(32), bucket: "emendas-test" }),
    async (endpoint, options) => {
      calls.push({ method: options.method, endpoint, body: options.body });
      const key = endpoint.split("/objects/")[1];
      if (options.method === "PUT") {
        return Response.json({ success: true, result: { key, size: options.body?.length } });
      }
      if (options.method === "GET") {
        return new Response(new Uint8Array([1, 2, 3]), { headers: { "Content-Length": "3" } });
      }
      return Response.json({ success: true });
    },
    () => "development",
  );

  const saved = await service.save(amendmentId, Buffer.from("abc"), "text/plain");
  assert.match(saved.objectPath, /emendas-attachments\/development\//);
  assert.equal(calls[0].method, "PUT");
  const chunks: number[] = [];
  for await (const chunk of await service.open(saved.objectPath)) chunks.push(...chunk);
  assert.deepEqual(chunks, [1, 2, 3]);
  await assert.rejects(
    service.open(saved.objectPath.replace("/development/", "/production/")),
    (error) => error instanceof EmendaAttachmentError && error.status === 403,
  );
});
