import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readFile, mkdir } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import type { BulkSuggestions } from "@shared/bulkRecords";
import { readDocxText } from "./docx";

const execute = promisify(execFile);
const normalized = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const months = ["janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const validDate = (year: number, month: number, day: number) => {
  const value = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const date = new Date(`${value}T12:00:00Z`);
  return year >= 1900 && year <= 2100 && Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : undefined;
};

export function recognizeFields(text: string, types: string[], exercises: string[]): BulkSuggestions["suggestions"] {
  const source = normalized(text);
  // Prefer the first heading over types merely cited later in the document.
  // At the same position, a complete label wins over a shorter nested label.
  const matches = types.map((label) => {
    const escaped = normalized(label).replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
    const match = new RegExp(`(^|[^a-z])${escaped}([^a-z]|$)`).exec(source.slice(0, 8000));
    return { label, position: match ? match.index + match[1].length : Infinity };
  }).filter((match) => Number.isFinite(match.position)).sort((a, b) => a.position - b.position || b.label.length - a.label.length);
  const type = matches[0]?.label;
  const candidates: Array<{ date: string; explicit: boolean }> = [];
  for (const line of source.split(/\n/)) {
    const explicit = /(?:espinosa|data(?:\s+(?:do documento|da atividade|de emissao))?\s*[:\-]|datad[oa]|assinad[oa])/.test(line);
    for (const match of Array.from(line.matchAll(/\b(19\d{2}|20\d{2})-(\d{2})-(\d{2})\b/g))) {
      const date = validDate(+match[1], +match[2], +match[3]);
      if (date) candidates.push({ date, explicit });
    }
    for (const match of Array.from(line.matchAll(/\b(\d{1,2})[/. -](\d{1,2})[/. -](20\d{2}|19\d{2})\b/g))) {
      const date = validDate(+match[3], +match[2], +match[1]);
      if (date) candidates.push({ date, explicit });
    }
    for (const match of Array.from(line.matchAll(/\b(\d{1,2})\s+de\s+([a-z]+)\s+de\s+(20\d{2}|19\d{2})\b/g))) {
      const date = validDate(+match[3], months.indexOf(match[2]) + 1, +match[1]);
      if (date) candidates.push({ date, explicit });
    }
  }
  const preferred = candidates.some((item) => item.explicit) ? candidates.filter((item) => item.explicit) : candidates;
  const distinct = Array.from(new Set(preferred.map((item) => item.date)));
  const date = distinct.length === 1 ? distinct[0] : undefined;
  const numberMatch = source.slice(0, 2500).match(/(?:n[º°o.]|numero)\s*[.:º°o-]*\s*(\d{1,9})(?:\s*[/\-]\s*\d{4})?/);
  const number = numberMatch && +numberMatch[1] > 0 ? +numberMatch[1] : undefined;
  return { ...(type ? { type } : {}), ...(date ? { date } : {}),
    ...(number ? { number } : {}), ...(date && exercises.includes(date.slice(0, 4)) ? { exercicio: date.slice(0, 4) } : {}) };
}

let processing = 0;
export async function analyzeFile(file: { path: string; name: string; mime: string }, types: string[], exercises: string[]): Promise<BulkSuggestions> {
  if (processing >= 2) throw Object.assign(new Error("A leitura está ocupada. Tente novamente ou preencha manualmente."), { status: 429 });
  processing++;
  let text = "", method: BulkSuggestions["method"] = "none";
  const warnings: string[] = [];
  try {
    if (file.mime === "application/pdf") {
      const result = await execute("pdftotext", ["-f", "1", "-l", "5", "-layout", file.path, "-"],
        { timeout: 15000, maxBuffer: 512 * 1024 });
      text = result.stdout;
      const detected = recognizeFields(text, types, exercises);
      if (text.replace(/\s/g, "").length >= 40 || (detected.type && detected.date)) method = "text";
    } else if (file.mime === "text/plain") {
      text = (await readFile(file.path, "utf8")).slice(0, 100000);
      method = "text";
    } else if (/\.docx$/i.test(file.name)) {
      text = (await readDocxText(file.path)).slice(0, 100000);
      method = "text";
    }
    if (method === "none" && (file.mime === "application/pdf" || file.mime.startsWith("image/"))) {
      let image = file.path;
      if (file.mime === "application/pdf") {
        const prefix = path.join(path.dirname(file.path), "ocr-page");
        await execute("pdftoppm", ["-f", "1", "-l", "1", "-singlefile", "-scale-to", "2000", "-png", file.path, prefix],
          { timeout: 20000, maxBuffer: 1024 * 1024 });
        image = `${prefix}.png`;
      } else {
        const { default: sharp } = await import("sharp");
        image = path.join(path.dirname(file.path), "ocr-image.png");
        await sharp(file.path, { limitInputPixels: 16000000 })
          .resize(2000, 2000, { fit: "inside", withoutEnlargement: true }).png().toFile(image);
      }
      const { createWorker } = await import("tesseract.js");
      const cachePath = path.join(os.tmpdir(), "legislative-ocr-language");
      await mkdir(cachePath, { recursive: true });
      const worker = await createWorker("por", 1, { cachePath, errorHandler: () => {} });
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const result = await Promise.race([
          worker.recognize(image),
          new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("A leitura excedeu o tempo permitido.")), 30000); }),
        ]);
        text = result.data.text;
        method = "ocr";
        if (file.mime === "application/pdf") warnings.push("OCR aplicado à primeira página do PDF.");
      } finally {
        if (timer) clearTimeout(timer);
        await worker.terminate();
      }
    }
    if (!text.trim()) {
      method = "filename";
      warnings.push("Não foi possível ler o conteúdo. As sugestões usam somente o nome do arquivo.");
    }
    const suggestions = recognizeFields(text || file.name, types, exercises);
    if (method === "text" && file.mime === "application/pdf") warnings.push("Leitura interna das primeiras cinco páginas do PDF.");
    if (!suggestions.type) warnings.push("Tipo não identificado: selecione um tipo cadastrado.");
    if (!suggestions.date) warnings.push("Data não identificada com segurança: informe a data do documento.");
    warnings.push("Revise as sugestões antes de salvar. A leitura automática pode conter erros.");
    return { suggestions, method, warnings, excerpt: text.slice(0, 5000) };
  } finally { processing--; }
}
