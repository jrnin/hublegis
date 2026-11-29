// Temporary R2 object only. No application user or database record is changed.
import assert from "node:assert/strict";
import sharp from "sharp";
import { AvatarFiles } from "../server/users/avatars";

if (process.env.NODE_ENV === "production") throw new Error("Somente no desenvolvimento.");
const files = new AvatarFiles();
const bytes = await sharp({ create: { width: 8, height: 8, channels: 3, background: "#0B663C" } }).webp().toBuffer();
let name: string | undefined;
try {
  name = await files.save(bytes);
  assert.deepEqual(await files.open(name), bytes);
  console.log("OK: avatar gravado e lido integralmente no Cloudflare R2.");
} finally {
  if (name) { await files.remove(name); console.log("OK: imagem temporária removida; nenhum usuário foi alterado."); }
}
