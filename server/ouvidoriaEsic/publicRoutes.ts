import type { Express } from "express";
import { neonSql } from "../db";
import { PublicRepository } from "./publicRepository";
import { createPublicRouter } from "./publicHttp";
import { createPublicSqlAdapter } from "./publicSqlAdapter";
import { PrivateCitizenAttachmentStorage } from "./privateAttachmentStorage";
import { sendManifestationOpenedEmail, sendManifestationStaffOpenedEmail } from "./notifications";

export function registerPublicOuvidoriaRoutes(app: Express) {
  const runner = createPublicSqlAdapter((text, params) => neonSql(text, params));
  const attachments = new PrivateCitizenAttachmentStorage();
  const repository = new PublicRepository(runner, attachments);
  const removeExpiredUploads = async () => {
    try {
      const expired = await repository.expireStagedAttachments();
      await Promise.all(expired.map((item) => attachments.discardStaged({
        attachmentIds: [item.id], temporaryOwnerHash: item.temporary_owner_hash,
      })));
    } catch {
      console.error("Ouvidoria staged-attachment cleanup failed.");
    }
  };
  const cleanupTimer = setInterval(() => { void removeExpiredUploads(); }, 15 * 60 * 1000);
  cleanupTimer.unref();
  app.use("/api/public", createPublicRouter(
    repository, process.env.SESSION_SECRET ?? "", attachments,
    sendManifestationOpenedEmail,
    sendManifestationStaffOpenedEmail,
  ));
}