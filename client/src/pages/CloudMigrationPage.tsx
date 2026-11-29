import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Upload, Cloud, Database, CheckCircle, AlertTriangle, FileText } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";

interface MigrationStatus {
  documentsTotal: number;
  documentsInCloud: number;
  usersTotal: number;
  usersWithAvatars: number;
  newsTotal: number;
  newsWithImages: number;
  filesInBackups: number;
  cloudStorageConfigured: boolean;
}

interface MigrationStats {
  totalFiles: number;
  migratedFiles: number;
  pendingFiles: number;
  errors: number;
}

export default function CloudMigrationPage() {
  const [migrationProgress, setMigrationProgress] = useState(0);
  const [currentStep, setCurrentStep] = useState<string>('');
  const [migrationLog, setMigrationLog] = useState<string[]>([]);
  
  const queryClient = useQueryClient();

  // Query migration status
  const { data: status, isLoading } = useQuery<MigrationStatus>({
    queryKey: ['/api/admin/cloud-migration/status'],
  });

  // Migration mutation
  const migrationMutation = useMutation({
    mutationFn: async (action: string) => {
      return apiRequest(`/api/admin/cloud-migration/${action}`, {
        method: 'POST',
      });
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['/api/admin/cloud-migration/status'] });
      if (data.message) {
        setMigrationLog(prev => [...prev, `✓ ${data.message}`]);
      }
    },
    onError: (error) => {
      setMigrationLog(prev => [...prev, `✗ Erro: ${error.message}`]);
    }
  });

  const calculateProgress = () => {
    if (!status) return 0;
    const totalItems = status.documentsTotal + status.usersTotal + status.newsTotal;
    const migratedItems = status.documentsInCloud + status.usersWithAvatars + status.newsWithImages;
    return totalItems > 0 ? Math.round((migratedItems / totalItems) * 100) : 0;
  };

  const handleMigration = async (action: string) => {
    setCurrentStep(`Executando: ${action}`);
    await migrationMutation.mutateAsync(action);
    setMigrationProgress(calculateProgress());
  };

  if (isLoading) {
    return <div className="flex justify-center items-center h-64">Carregando status da migração...</div>;
  }

  const progress = calculateProgress();

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div className="flex items-center gap-2">
        <Cloud className="h-8 w-8 text-blue-600" />
        <div>
          <h1 className="text-3xl font-bold">Migração para Object Storage</h1>
          <p className="text-muted-foreground">
            Sincronização completa do sistema com armazenamento em nuvem
          </p>
        </div>
      </div>

      {/* Status Overview */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Object Storage</CardTitle>
            <Cloud className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {status?.cloudStorageConfigured ? 'Configurado' : 'Pendente'}
            </div>
            <Badge variant={status?.cloudStorageConfigured ? 'default' : 'destructive'}>
              {status?.cloudStorageConfigured ? 'Ativo' : 'Inativo'}
            </Badge>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Documentos</CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {status?.documentsInCloud}/{status?.documentsTotal}
            </div>
            <p className="text-xs text-muted-foreground">
              arquivos na nuvem
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Progresso Total</CardTitle>
            <Database className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{progress}%</div>
            <Progress value={progress} className="mt-2" />
          </CardContent>
        </Card>
      </div>

      {/* Migration Actions */}
      <Card>
        <CardHeader>
          <CardTitle>Ações de Migração</CardTitle>
          <CardDescription>
            Execute as etapas para migrar completamente o sistema para object storage
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {progress < 100 && (
            <Alert>
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>
                {status?.filesInBackups ? 
                  `${status.filesInBackups} arquivos encontrados nos backups para migração` :
                  'Sistema pronto para migração completa para a nuvem'
                }
              </AlertDescription>
            </Alert>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Button
              onClick={() => handleMigration('prepare-documents')}
              disabled={migrationMutation.isPending}
              variant="outline"
              className="h-20 flex flex-col items-center gap-2"
            >
              <Upload className="h-6 w-6" />
              <div className="text-center">
                <div className="font-semibold">Preparar Documentos</div>
                <div className="text-xs text-muted-foreground">
                  Atualizar caminhos no banco
                </div>
              </div>
            </Button>

            <Button
              onClick={() => handleMigration('sync-cloud-paths')}
              disabled={migrationMutation.isPending}
              variant="outline"
              className="h-20 flex flex-col items-center gap-2"
            >
              <Cloud className="h-6 w-6" />
              <div className="text-center">
                <div className="font-semibold">Sincronizar Caminhos</div>
                <div className="text-xs text-muted-foreground">
                  Object storage paths
                </div>
              </div>
            </Button>

            <Button
              onClick={() => handleMigration('validate-integration')}
              disabled={migrationMutation.isPending}
              variant="outline"
              className="h-20 flex flex-col items-center gap-2"
            >
              <CheckCircle className="h-6 w-6" />
              <div className="text-center">
                <div className="font-semibold">Validar Integração</div>
                <div className="text-xs text-muted-foreground">
                  Verificar funcionamento
                </div>
              </div>
            </Button>

            <Button
              onClick={() => handleMigration('complete-migration')}
              disabled={migrationMutation.isPending || progress < 80}
              className="h-20 flex flex-col items-center gap-2"
            >
              <Database className="h-6 w-6" />
              <div className="text-center">
                <div className="font-semibold">Finalizar Migração</div>
                <div className="text-xs text-muted-foreground">
                  Completar sincronização
                </div>
              </div>
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Migration Status */}
      {status && (
        <Card>
          <CardHeader>
            <CardTitle>Status Detalhado</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="flex justify-between items-center">
                <span>Documentos migrados:</span>
                <Badge variant="secondary">
                  {status.documentsInCloud}/{status.documentsTotal}
                </Badge>
              </div>
              
              <div className="flex justify-between items-center">
                <span>Usuários com avatars:</span>
                <Badge variant="secondary">
                  {status.usersWithAvatars}/{status.usersTotal}
                </Badge>
              </div>
              
              <div className="flex justify-between items-center">
                <span>Notícias com imagens:</span>
                <Badge variant="secondary">
                  {status.newsWithImages}/{status.newsTotal}
                </Badge>
              </div>
              
              <div className="flex justify-between items-center">
                <span>Object Storage:</span>
                <Badge variant={status.cloudStorageConfigured ? 'default' : 'destructive'}>
                  {status.cloudStorageConfigured ? 'Configurado' : 'Não configurado'}
                </Badge>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Migration Log */}
      {migrationLog.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Log de Migração</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="bg-slate-50 p-4 rounded-lg max-h-64 overflow-y-auto">
              {migrationLog.map((log, index) => (
                <div key={index} className="font-mono text-sm mb-1">
                  {log}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {currentStep && (
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-2">
              <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-600"></div>
              <span className="text-sm">{currentStep}</span>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}