import { CloudflareR2DocumentFiles, DocumentR2Error } from "../documents/r2Files";

const allowedTypes = new Set([
  "application/pdf", "application/msword", "text/plain",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
]);

export function activityR2FileInfo(
  input: { uploadedFileURL: string; originalFileName?: string; fileType?: string },
  files = new CloudflareR2DocumentFiles(),
) {
  if (!input.fileType || !allowedTypes.has(input.fileType))
    throw new DocumentR2Error(400, "Formato do anexo inválido. Envie o arquivo novamente.");
  const fileName = (input.originalFileName || "document")
    .split(/[\\/]/).pop()?.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 180);
  return {
    filePath: files.validatePath(input.uploadedFileURL),
    fileName: fileName || "document",
    fileType: input.fileType,
  };
}
