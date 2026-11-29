import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Download, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateSafe } from "@/lib/dateUtils";

interface TimelineDocument {
  id: number;
  documentType: string;
  documentNumber: string;
  exercicio: string;
  description: string;
  documentDate: string | null;
  status: string;
  parentDocumentId: number | null;
  hasFile: boolean;
  downloadUrl: string | null;
}

export function LinkedDocumentsTimeline({ kind, id }: { kind: "activity" | "document"; id: number }) {
  const url = kind === "activity"
    ? `/api/public/legislative-activities/${id}/documents`
    : `/api/public/documents/${id}/linked-documents`;
  const { data = [], isPending, isError, refetch } = useQuery<TimelineDocument[]>({
    queryKey: [url],
    queryFn: async () => {
      const response = await fetch(url);
      if (!response.ok) throw new Error("Não foi possível carregar os documentos vinculados.");
      return response.json();
    },
    enabled: Number.isSafeInteger(id) && id > 0,
  });

  return (
    <Card className="my-6 border shadow-sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-xl">
          <FileText className="h-5 w-5 text-[#0B663C]" />
          Documentos vinculados
        </CardTitle>
        <p className="text-sm text-muted-foreground">Acompanhe a sequência dos documentos e baixe os arquivos disponíveis.</p>
      </CardHeader>
      <CardContent>
        {isPending ? <p role="status" className="text-sm text-muted-foreground">Carregando documentos…</p>
          : isError ? <div role="alert" className="space-y-3">
            <p className="text-sm text-destructive">Não foi possível carregar os documentos vinculados.</p>
            <Button variant="outline" onClick={() => refetch()}>Tentar novamente</Button>
          </div>
          : data.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum documento vinculado a este cadastro.</p>
          : <ol aria-label="Linha do tempo dos documentos vinculados" className="ml-2 border-l-2 border-emerald-200">
            {data.map((document) => (
              <li key={document.id} className="relative pb-6 pl-6 last:pb-0">
                <span aria-hidden="true" className="absolute -left-[7px] top-1 h-3 w-3 rounded-full border-2 border-[#0B663C] bg-white" />
                <p className="mb-1 text-xs text-muted-foreground">
                  {document.documentDate ? formatDateSafe(document.documentDate, "dd/MM/yyyy") : "Data não informada"}
                  {document.status && ` · ${document.status}`}
                </p>
                <Link href={`/documentos/${document.id}`} className="font-semibold text-[#0B663C] hover:underline">
                  {document.documentType} Nº {document.documentNumber}/{document.exercicio}
                </Link>
                <p className="mt-2 whitespace-pre-wrap break-words text-sm text-muted-foreground">{document.description}</p>
                {document.parentDocumentId && <Link href={`/documentos/${document.parentDocumentId}`} className="mt-2 block text-xs text-[#0B663C] hover:underline">Consultar documento de origem</Link>}
                {document.hasFile && document.downloadUrl
                  ? <Button asChild variant="outline" size="sm" className="mt-3">
                    <a href={document.downloadUrl} target="_blank" rel="noopener noreferrer" aria-label={`Baixar ${document.documentType} Nº ${document.documentNumber}`}>
                      <Download className="mr-2 h-4 w-4" />Baixar documento
                    </a>
                  </Button>
                  : <p className="mt-2 text-xs text-muted-foreground">Arquivo não disponível para download.</p>}
              </li>
            ))}
          </ol>}
      </CardContent>
    </Card>
  );
}
