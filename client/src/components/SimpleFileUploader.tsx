import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Upload, X } from "lucide-react";

interface SimpleFileUploaderProps {
  onUploadComplete: (fileUrl: string, fileName: string, file?: File, mimeType?: string) => void;
  onUploadFile?: (file: File) => Promise<{ fileUrl: string; fileName?: string; mimeType?: string }>;
  onGetUploadUrl?: () => Promise<{ uploadURL: string; headers?: Record<string, string> }>;
  acceptedTypes?: string;
  maxFileSize?: number; // in bytes
  className?: string;
}

export function SimpleFileUploader({
  onUploadComplete,
  onUploadFile,
  onGetUploadUrl,
  acceptedTypes = "image/*",
  maxFileSize = 20 * 1024 * 1024, // 20MB default
  className = ""
}: SimpleFileUploaderProps) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const handleFileUpload = async (file: File) => {
    if (file.size > maxFileSize) {
      setError(`Arquivo muito grande. Tamanho máximo: ${Math.round(maxFileSize / 1024 / 1024)}MB`);
      return;
    }

    setUploading(true);
    setError(null);

    try {
      if (onUploadFile) {
        const result = await onUploadFile(file);
        if (!result.fileUrl) throw new Error("O servidor não confirmou o envio do arquivo.");
        onUploadComplete(result.fileUrl, result.fileName || file.name, file, result.mimeType || file.type);
        return;
      }

      // Get an upload URL from the backend (private object storage by default).
      const uploadUrlFunc: () => Promise<{ uploadURL: string; headers?: Record<string, string> }> =
        onGetUploadUrl || (async () => {
          const response = await fetch("/api/objects/upload", {
            method: "POST",
            credentials: "include",
          });
          const data = await response.json().catch(() => ({}));
          if (!response.ok) {
            throw new Error(data.message || data.error || "Não foi possível preparar o envio do arquivo.");
          }
          if (typeof data.uploadURL !== "string" || !data.uploadURL) {
            throw new Error("O servidor não retornou uma URL válida para o envio.");
          }
          return { uploadURL: data.uploadURL };
        });
      
      const result = await uploadUrlFunc();
      const { uploadURL } = result;
      if (typeof uploadURL !== "string" || !uploadURL) {
        throw new Error("O servidor não retornou uma URL válida para o envio.");
      }
      const headers = result.headers || {};
      
      // Upload file directly to object storage
      const uploadHeaders: Record<string, string> = {
        'Content-Type': file.type,
        ...(headers || {})
      };

      const response = await fetch(uploadURL, {
        method: 'PUT',
        headers: uploadHeaders,
        body: file,
      });

      if (!response.ok) {
        throw new Error(`Upload failed: ${response.status} ${response.statusText}`);
      }

      // Extract the public URL from the upload URL
      const fileUrl = uploadURL.split("?")[0]; // Remove signed query parameters
      onUploadComplete(fileUrl, file.name, file);
      
    } catch (error) {
      console.error('Upload error:', error);
      setError('Erro no upload: ' + (error instanceof Error ? error.message : 'Erro desconhecido'));
    } finally {
      setUploading(false);
    }
  };

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      handleFileUpload(file);
    }
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragOver(false);
    
    const file = event.dataTransfer.files[0];
    if (file) {
      handleFileUpload(file);
    }
  };

  const handleDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragOver(true);
  };

  const handleDragLeave = () => {
    setDragOver(false);
  };

  return (
    <div className={`space-y-4 ${className}`}>
      <div
        className={`
          border-2 border-dashed rounded-lg p-8 text-center transition-colors
          ${dragOver ? 'border-blue-500 bg-blue-50' : 'border-gray-300 hover:border-gray-400'}
        `}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
      >
        <Upload className="mx-auto h-12 w-12 text-gray-400 mb-4" />
        <p className="text-gray-600 mb-4">
          Arraste um arquivo aqui ou clique para selecionar
        </p>
        
        <Input
          type="file"
          accept={acceptedTypes}
          onChange={handleFileSelect}
          disabled={uploading}
          className="w-full max-w-sm mx-auto"
        />
      </div>

      {uploading && (
        <div className="text-center text-blue-600">
          Enviando arquivo...
        </div>
      )}

      {error && (
        <div className="text-center text-red-600 bg-red-50 p-3 rounded-lg flex items-center justify-between">
          <span>{error}</span>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setError(null)}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      )}
    </div>
  );
}