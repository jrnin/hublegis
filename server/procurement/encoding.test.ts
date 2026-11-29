import assert from "node:assert/strict";
import test from "node:test";
import { repairProcurementText } from "./encoding";
import { validatedProcurementFile } from "./files";

test("repairs Latin-1 mojibake while leaving valid Portuguese and ASCII unchanged", () => {
  assert.equal(repairProcurementText("AquisiÃ§Ã£o de VeÃ­culo"), "Aquisição de Veículo");
  assert.equal(repairProcurementText("Câmara Municipal de Urânia"), "Câmara Municipal de Urânia");
  assert.equal(repairProcurementText("Processo 17/2026"), "Processo 17/2026");
});

test("repairs nested procurement text and preserves non-Latin characters", () => {
  assert.deepEqual(
    repairProcurementText({
      description: "LicitaÃ§Ã£o para aquisiÃ§Ã£o",
      files: ["Aviso de LicitaÃ§Ã£o.pdf", "📄 Edital.pdf"],
      version: 2,
    }),
    {
      description: "Licitação para aquisição",
      files: ["Aviso de Licitação.pdf", "📄 Edital.pdf"],
      version: 2,
    },
  );
});

test("uploaded filenames are corrected before they are persisted", () => {
  const pdf = Buffer.from("%PDF-1.4\n%%EOF");
  const uploaded = validatedProcurementFile({
    originalname: "Proc 17 - AquisiÃ§Ã£o Veiculo.pdf",
    size: pdf.length,
    buffer: pdf,
  });
  assert.equal(uploaded.fileName, "Proc 17 - Aquisição Veiculo.pdf");
});
