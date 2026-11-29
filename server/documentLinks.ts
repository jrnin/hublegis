import type { Express, RequestHandler } from "express";
import type { Document } from "../shared/schema";

type LinkStorage = {
  getDocument(id: number): Promise<unknown>;
  getLegislativeActivity(id: number): Promise<{ id?: number; approved?: boolean | null } | undefined>;
  getLinkedDocuments(kind: "activity" | "document", id: number): Promise<Document[]>;
};

export function registerDocumentLinkRoutes(app: Express, requireAuth: RequestHandler, storage: LinkStorage) {
  for (const kind of ["activity", "document"] as const) {
    const path = kind === "activity"
      ? "/api/public/legislative-activities/:id/documents"
      : "/api/public/documents/:id/linked-documents";
    app.get(path, async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isSafeInteger(id) || id <= 0) {
        return res.status(400).json({ message: "Identificador inválido." });
      }
      try {
        const target = kind === "activity"
          ? await storage.getLegislativeActivity(id)
          : await storage.getDocument(id);
        if (!target || (kind === "activity" && (target as { approved?: boolean }).approved === false)) {
          return res.status(404).json({ message: "Registro não encontrado." });
        }
        // Follow incoming document links too, without looping over legacy cycles.
        const seen = new Set<number>(kind === "document" ? [id] : []);
        const documents: Document[] = [];
        const queue = [...await storage.getLinkedDocuments(kind, id)];
        for (let index = 0; index < queue.length; index++) {
          const document = queue[index];
          if (seen.has(document.id)) continue;
          seen.add(document.id);
          documents.push(document);
          queue.push(...await storage.getLinkedDocuments("document", document.id));
        }
        const timestamp = (document: Document) => {
          const value = new Date(document.documentDate ?? document.createdAt ?? "").getTime();
          return Number.isFinite(value) ? value : 0;
        };
        documents.sort((a, b) => timestamp(a) - timestamp(b) || a.id - b.id);
        res.json(documents.map((document) => ({
          id: document.id,
          documentType: document.documentType,
          documentNumber: document.documentNumber,
          exercicio: document.exercicio,
          description: document.description,
          documentDate: document.documentDate,
          status: document.status,
          parentDocumentId: document.parentDocumentId,
          hasFile: Boolean(document.filePath),
          downloadUrl: document.filePath ? `/api/public/document-download/${document.id}` : null,
        })));
      } catch (error) {
        console.error("Error fetching public linked documents:", error);
        res.status(500).json({ message: "Não foi possível carregar os documentos vinculados." });
      }
    });
  }
  for (const kind of ["activity", "document"] as const) {
    const path = kind === "activity" ? "/api/activities/:id/documents" : "/api/documents/:id/linked-documents";
    app.get(path, requireAuth, async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isSafeInteger(id) || id <= 0) {
        return res.status(400).json({ message: "Identificador inválido." });
      }
      try {
        const target = kind === "activity" ? await storage.getLegislativeActivity(id) : await storage.getDocument(id);
        if (!target) return res.status(404).json({ message: "Registro não encontrado." });
        res.json(await storage.getLinkedDocuments(kind, id));
      } catch (error) {
        console.error("Error fetching linked documents:", error);
        res.status(500).json({ message: "Não foi possível carregar os documentos vinculados." });
      }
    });
  }
}
