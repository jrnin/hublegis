import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import type { Document } from "@shared/schema";
import { apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { formatDateSafe } from "@/lib/dateUtils";

export function LinkedDocuments({ kind, id }: { kind: "activity" | "document"; id: number }) {
  const url = kind === "activity"
    ? `/api/activities/${id}/documents`
    : `/api/documents/${id}/linked-documents`;
  const { data = [], isPending, isError, refetch } = useQuery<Document[]>({
    queryKey: ["/api/document-links", kind, id],
    queryFn: () => apiRequest<Document[]>(url),
    enabled: Number.isSafeInteger(id) && id > 0,
  });

  return (
    <Card>
      <CardHeader><CardTitle>Documentos vinculados</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        {isPending ? <p className="text-sm text-muted-foreground">Carregando documentos…</p>
          : isError ? <div role="alert">
            <p className="text-sm text-destructive">Não foi possível carregar os documentos vinculados.</p>
            <Button type="button" variant="outline" onClick={() => refetch()}>Tentar novamente</Button>
          </div>
          : data.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum documento vinculado a este cadastro.</p>
          : data.map((document) => (
            <div key={document.id} className="rounded-md border p-3 space-y-2">
              <Link href={`/documents/${document.id}`} className="font-medium text-primary hover:underline">
                {document.documentType} Nº {document.documentNumber}/{document.exercicio}
              </Link>
              <p className="text-sm whitespace-pre-wrap break-words">{document.description}</p>
              <p className="text-xs text-muted-foreground">
                {formatDateSafe(document.documentDate, "dd/MM/yyyy")} · {document.status}
              </p>
              {document.filePath && <a href={`/api/files/documents/${document.id}`} target="_blank" rel="noopener noreferrer" className="inline-block text-sm text-primary hover:underline">Visualizar arquivo</a>}
            </div>
          ))}
      </CardContent>
    </Card>
  );
}
