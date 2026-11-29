import assert from "node:assert/strict";
import { test } from "node:test";
import { activityR2FileInfo } from "./files";
import { CloudflareR2DocumentFiles, MAX_DOCUMENT_FILE_BYTES, validateDocumentUpload } from "../documents/r2Files";

const config = () => ({ accountId: "a".repeat(32), bucket: "camara-teste" });
const files = new CloudflareR2DocumentFiles(config, async () => {
  throw new Error("Validar metadados não deve acessar o armazenamento");
});
const filePath = `r2/${config().accountId}/${config().bucket}/documents/2026/10/00000000-0000-4000-8000-000000000000`;

test("cadastro e edição preservam caminho R2, nome limpo e tipo verificado", () => {
  const info = activityR2FileInfo({
    uploadedFileURL: filePath,
    originalFileName: "../Indicação\n60.pdf",
    fileType: "application/pdf",
  }, files);
  assert.deepEqual(info, {
    filePath, fileName: "Indicação60.pdf", fileType: "application/pdf",
  });
  assert.equal(files.validatePath(info.filePath), filePath);
});

test("anexos rejeitam outros buckets, diretórios, travessia e conteúdo ativo", () => {
  for (const invalidPath of [
    filePath.replace("camara-teste", "outro-bucket"),
    filePath.replace("/documents/", "/news-media/"),
    filePath.replace("/2026/10/", "/2026/../"),
    "https://example.com/arquivo.pdf",
  ]) {
    assert.throws(() => activityR2FileInfo({
      uploadedFileURL: invalidPath, fileType: "application/pdf",
    }, files));
  }
  assert.throws(() => activityR2FileInfo({
    uploadedFileURL: filePath, fileType: "text/html",
  }, files), /Formato do anexo inválido/);
});

test("atividades mantêm suporte a formatos Office antigos e atuais", () => {
  const legacyOffice = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
  for (const ext of ["xls", "ppt", "doc", "xlsx", "pptx", "docx"]) {
    const buffer = ext.endsWith("x") ? Buffer.from([0x50, 0x4b, 0x03, 0x04]) : legacyOffice;
    const verified = validateDocumentUpload({ originalname: `anexo.${ext}`, buffer });
    assert.equal(activityR2FileInfo({
      uploadedFileURL: filePath,
      originalFileName: verified.fileName,
      fileType: verified.mimeType,
    }, files).fileType, verified.mimeType);
    assert.throws(() => validateDocumentUpload({
      originalname: `falso.${ext}`, buffer: Buffer.from("não é Office"),
    }), /não corresponde/);
  }
});

test("arquivos vazios e maiores que 20 MB não são aceitos", () => {
  for (const buffer of [Buffer.alloc(0), Buffer.alloc(MAX_DOCUMENT_FILE_BYTES + 1)]) {
    assert.throws(() => validateDocumentUpload({ originalname: "anexo.pdf", buffer }), /20 MB/);
  }
});
