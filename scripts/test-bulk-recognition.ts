import assert from "node:assert/strict";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { analyzeFile } from "../server/bulkRecords/recognition";

// Synthetic documents only: never reads or uploads real legislative files.
function pdf(objects: Buffer[]) {
  const parts = [Buffer.from("%PDF-1.4\n")];
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(parts.reduce((sum, part) => sum + part.length, 0));
    parts.push(Buffer.from(`${index + 1} 0 obj\n`), object, Buffer.from("\nendobj\n"));
  });
  const xref = parts.reduce((sum, part) => sum + part.length, 0);
  parts.push(Buffer.from(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.slice(1).map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`));
  return Buffer.concat(parts);
}
const directory = await mkdtemp(path.join(os.tmpdir(), "bulk-ocr-check-"));
try {
  const stream = "BT /F1 20 Tf 50 700 Td (OFICIO No. 42) Tj 0 -40 Td (Espinosa, 07 de outubro de 2026) Tj ET";
  const digital = pdf([
    Buffer.from("<< /Type /Catalog /Pages 2 0 R >>"),
    Buffer.from("<< /Type /Pages /Kids [3 0 R] /Count 1 >>"),
    Buffer.from("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>"),
    Buffer.from("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"),
    Buffer.from(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`),
  ]);
  const digitalPath = path.join(directory, "digital.pdf");
  await writeFile(digitalPath, digital);
  const text = await analyzeFile({ path: digitalPath, name: "digital.pdf", mime: "application/pdf" }, ["Ofício"], ["2026"]);
  assert.equal(text.method, "text");
  assert.equal(text.suggestions.type, "Ofício");
  assert.equal(text.suggestions.date, "2026-10-07");
  assert.equal(text.suggestions.number, 42);
  console.log("PDF com texto: tipo, número e data reconhecidos.");
  const jpeg = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="500"><rect width="1600" height="500" fill="white"/><g fill="black" font-family="DejaVu Sans" font-size="54"><text x="70" y="140">OFICIO No. 42</text><text x="70" y="270">Espinosa, 07 de outubro de 2026</text></g></svg>`)).jpeg({ quality: 95 }).toBuffer();
  const imageStream = "q 600 0 0 188 0 500 cm /Im0 Do Q";
  const scanned = pdf([
    Buffer.from("<< /Type /Catalog /Pages 2 0 R >>"),
    Buffer.from("<< /Type /Pages /Kids [3 0 R] /Count 1 >>"),
    Buffer.from("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>"),
    Buffer.concat([Buffer.from(`<< /Type /XObject /Subtype /Image /Width 1600 /Height 500 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`), jpeg, Buffer.from("\nendstream")]),
    Buffer.from(`<< /Length ${imageStream.length} >>\nstream\n${imageStream}\nendstream`),
  ]);
  const scannedPath = path.join(directory, "scanned.pdf");
  await writeFile(scannedPath, scanned);
  const ocr = await analyzeFile({ path: scannedPath, name: "scanned.pdf", mime: "application/pdf" }, ["Ofício"], ["2026"]);
  assert.equal(ocr.method, "ocr");
  assert.equal(ocr.suggestions.type, "Ofício");
  assert.equal(ocr.suggestions.date, "2026-10-07");
  console.log("PDF digitalizado: OCR reconheceu tipo e data.");
  const imagePath = path.join(directory, "image.jpg");
  await writeFile(imagePath, jpeg);
  const image = await analyzeFile({ path: imagePath, name: "image.jpg", mime: "image/jpeg" }, ["Ofício"], ["2026"]);
  assert.equal(image.method, "ocr");
  assert.equal(image.suggestions.date, "2026-10-07");
  console.log("Imagem: OCR reconheceu a data.");
} finally { await rm(directory, { recursive: true, force: true }); }
