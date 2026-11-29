import assert from "node:assert/strict";
import test from "node:test";
import { detectPublicAttachmentMime } from "./privateAttachmentStorage";

test("private attachment inspection accepts only PDF, JPEG and PNG signatures", () => {
  assert.equal(detectPublicAttachmentMime(Buffer.from("%PDF-1.7\nreport\n%%EOF")), "application/pdf");
  assert.equal(detectPublicAttachmentMime(Buffer.from([0xff, 0xd8, 0xff, 0xdb, 0x00])), "image/jpeg");
  assert.equal(detectPublicAttachmentMime(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), "image/png");
  assert.equal(detectPublicAttachmentMime(Buffer.from("<svg><script>alert(1)</script></svg>")), undefined);
  assert.equal(detectPublicAttachmentMime(Buffer.from("%PDF-1.7\nno closing marker")), undefined);
});