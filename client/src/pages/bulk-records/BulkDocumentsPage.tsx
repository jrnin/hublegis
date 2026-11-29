import { useLocation } from "wouter";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LockKeyhole } from "lucide-react";
import BulkRecordsPage from "./BulkRecordsPage";

export default function BulkDocumentsPage() {
  const { user, isLoading } = useAuth();
  const [, navigate] = useLocation();

  if (isLoading) {
    return <main className="container mx-auto max-w-3xl px-4 py-10">
      <Card aria-busy="true">
        <CardHeader>
          <div className="h-6 w-48 animate-pulse rounded bg-muted" />
          <div className="h-4 w-64 animate-pulse rounded bg-muted" />
        </CardHeader>
        <CardContent><div className="h-24 animate-pulse rounded bg-muted" /></CardContent>
      </Card>
    </main>;
  }

  if (user?.role !== "admin") {
    return <main className="container mx-auto max-w-3xl px-4 py-10">
      <Card>
        <CardHeader>
          <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <LockKeyhole className="h-5 w-5" />
          </div>
          <CardTitle>Acesso restrito</CardTitle>
          <CardDescription>O cadastro de documentos em massa está disponível somente para administradores.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="outline" onClick={() => navigate("/documents")}>Voltar à lista de documentos</Button>
        </CardContent>
      </Card>
    </main>;
  }

  return <BulkRecordsPage module="document" />;
}
