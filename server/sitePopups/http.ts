import { Router, type RequestHandler } from "express";
import multer from "multer";
import { SitePopupStore, type PopupRow } from "./store";
import { MAX_POPUP_BYTES, popupActivation, popupFields, popupId, validatePopupImage } from "./validation";

function responseRow(row: PopupRow) {
  return { ...row, imageUrl: `/api/public/site-popups/${row.id}/image?v=${encodeURIComponent(row.updatedAt)}` };
}

export function createSitePopupRouter(store: SitePopupStore, authenticate: RequestHandler) {
  const router = Router();
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_POPUP_BYTES, files: 1, fields: 5, fieldSize: 4096, parts: 6 },
  }).single("image");
  const imageUpload: RequestHandler = (req, res, next) => {
    upload(req, res, (error) => {
      if (error) {
        return res.status(400).json({
          message: error.code === "LIMIT_FILE_SIZE" ? "A imagem deve ter no máximo 5MB." : "Envie somente uma imagem e os campos do pop-up.",
        });
      }
      next();
    });
  };
  const validId: RequestHandler = (req, res, next) => {
    if (!popupId.safeParse(req.params.id).success) return res.status(400).json({ message: "Identificador do pop-up inválido." });
    next();
  };

  router.get("/api/public/site-popup", async (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const popup = await store.active();
      res.json(popup ? responseRow(popup) : null);
    } catch (error) {
      console.error("Erro ao carregar pop-up público:", error);
      res.status(500).json({ message: "Não foi possível carregar o pop-up." });
    }
  });
  router.get("/api/public/site-popups/:id/image", validId, async (req, res) => {
    try {
      const image = await store.image(req.params.id);
      if (!image) return res.status(404).json({ message: "Imagem não encontrada." });
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.type(image.mimeType).send(Buffer.from(image.data, "base64"));
    } catch (error) {
      console.error("Erro ao carregar imagem do pop-up:", error);
      res.status(500).json({ message: "Não foi possível carregar a imagem." });
    }
  });
  // Authentication is applied before multipart parsing or any administrative read/write.
  router.use("/api/admin/site-popups", authenticate);
  router.get("/api/admin/site-popups", async (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try { res.json((await store.list()).map(responseRow)); }
    catch (error) {
      console.error("Erro ao listar pop-ups:", error);
      res.status(500).json({ message: "Não foi possível carregar os pop-ups." });
    }
  });
  const save: RequestHandler = async (req, res) => {
    const fields = popupFields.safeParse(req.body);
    if (!fields.success) return res.status(400).json({ message: fields.error.issues[0].message });
    if (req.method === "POST" && !req.file) return res.status(400).json({ message: "Selecione uma imagem para o pop-up." });
    let image;
    if (req.file) {
      try { image = await validatePopupImage(req.file); }
      catch (error) { return res.status(400).json({ message: (error as Error).message }); }
    }
    try {
      const input = { ...fields.data, image };
      const row = req.method === "POST" ? await store.create(input) : await store.update(req.params.id, input);
      if (!row) return res.status(404).json({ message: "Pop-up não encontrado." });
      res.status(req.method === "POST" ? 201 : 200).json(responseRow(row));
    } catch (error) {
      console.error("Erro ao salvar pop-up:", error);
      res.status(500).json({ message: "Não foi possível salvar o pop-up." });
    }
  };
  router.post("/api/admin/site-popups", imageUpload, save);
  router.put("/api/admin/site-popups/:id", validId, imageUpload, save);
  router.patch("/api/admin/site-popups/:id/activation", validId, async (req, res) => {
    const fields = popupActivation.safeParse(req.body);
    if (!fields.success) return res.status(400).json({ message: "Informe se o pop-up deve ser ativado ou desativado." });
    try {
      const row = await store.activate(req.params.id, fields.data.isActive);
      if (!row) return res.status(404).json({ message: "Pop-up não encontrado." });
      res.json(responseRow(row));
    } catch (error) {
      console.error("Erro ao ativar pop-up:", error);
      res.status(500).json({ message: "Não foi possível alterar a ativação do pop-up." });
    }
  });
  router.delete("/api/admin/site-popups/:id", validId, async (req, res) => {
    try {
      if (!await store.delete(req.params.id)) return res.status(404).json({ message: "Pop-up não encontrado." });
      res.status(204).send();
    } catch (error) {
      console.error("Erro ao excluir pop-up:", error);
      res.status(500).json({ message: "Não foi possível excluir o pop-up." });
    }
  });
  return router;
}