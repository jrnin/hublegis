import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Helmet } from 'react-helmet';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ClipboardList, Eye, Users, Calendar, Download, Plus } from 'lucide-react';
import { Link } from 'wouter';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { useToast } from '@/hooks/use-toast';
import { apiRequest } from '@/lib/queryClient';

interface Survey {
  id: number;
  title: string;
  description: string;
  isActive: boolean;
  createdAt: string;
  responseCount: number;
  createdByUser: {
    name: string;
  };
}

export default function FormularioList() {
  const [isImporting, setIsImporting] = useState(false);
  const [changingStatusId, setChangingStatusId] = useState<number | null>(null);
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  const { data: surveys, isLoading } = useQuery<Survey[]>({
    queryKey: ['/api/surveys'],
  });

  const handleImportFromCode = async () => {
    setIsImporting(true);
    try {
      const response = await apiRequest('POST', '/api/surveys/import-from-code');
      const result = await response.json();
      
      toast({
        title: result.alreadyExists ? "Formulário já cadastrado" : "Formulário importado com sucesso!",
        description: result.message,
        variant: result.alreadyExists ? "default" : undefined,
      });
      
      // Refetch surveys to show the new imported survey
      queryClient.invalidateQueries({ queryKey: ['/api/surveys'] });
      void queryClient.invalidateQueries({ queryKey: ['/api/public/formularios'] });
      
    } catch (error: any) {
      toast({
        title: "Erro ao importar formulário",
        description: error.message || "Tente novamente em alguns instantes.",
        variant: "destructive",
      });
    } finally {
      setIsImporting(false);
    }
  };

  const changeStatus = async (survey: Survey) => {
    if (changingStatusId !== null) return;
    setChangingStatusId(survey.id);
    try {
      await apiRequest('PATCH', `/api/surveys/${survey.id}/status`, { isActive: !survey.isActive });
      await queryClient.invalidateQueries({ queryKey: ['/api/surveys'] });
      void queryClient.invalidateQueries({ queryKey: [`/api/surveys/${survey.id}`] });
      void queryClient.invalidateQueries({ queryKey: ['/api/public/formularios'] });
      void queryClient.invalidateQueries({ queryKey: [`/api/public/formularios/${survey.id}`] });
      toast({
        title: survey.isActive ? "Formulário desativado" : "Formulário ativado",
        description: survey.isActive ? "Ele não está mais disponível no portal público." : "Ele já pode ser acessado no portal público.",
      });
    } catch (error) {
      toast({ title: "Não foi possível alterar o status", description: error instanceof Error ? error.message : "Tente novamente.", variant: "destructive" });
    } finally {
      setChangingStatusId(null);
    }
  };

  const formatDate = (dateString: string) => {
    return format(new Date(dateString), "dd 'de' MMMM 'de' yyyy", { locale: ptBR });
  };

  const formatDateTime = (dateString: string) => {
    return format(new Date(dateString), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR });
  };

  if (isLoading) {
    return (
      <div className="py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 md:px-8">
          <div className="animate-pulse">
            <div className="h-8 bg-gray-200 rounded w-1/4 mb-4"></div>
            <div className="space-y-4">
              {[...Array(5)].map((_, i) => (
                <div key={i} className="h-24 bg-gray-200 rounded"></div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <Helmet>
        <title>Formulários - Sistema Legislativo</title>
      </Helmet>
      
      <div className="py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 md:px-8">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between mb-8">
            <div>
              <h1 className="text-3xl font-bold gradient-heading flex items-center gap-3">
                <ClipboardList className="h-8 w-8 text-blue-600" />
                Formulários
              </h1>
              <p className="mt-1 text-slate-500">
                Gerencie formulários de pesquisa e visualize as respostas em tempo real
              </p>
            </div>
            
            <div className="mt-4 flex flex-wrap gap-2 md:mt-0">
              <Link href="/formularios/novo">
                <Button className="flex items-center gap-2 bg-blue-600 text-white hover:bg-blue-700">
                  <Plus className="h-4 w-4" />
                  Novo formulário
                </Button>
              </Link>
              <Button
                onClick={handleImportFromCode}
                disabled={isImporting}
                variant="outline"
                className="flex items-center gap-2"
              >
                <Download className="h-4 w-4" />
                {isImporting ? 'Importando...' : 'Importar padrão'}
              </Button>
            </div>
          </div>

          {/* Estatísticas */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-slate-600">Total de Formulários</p>
                    <p className="text-2xl font-bold text-slate-900">
                      {surveys?.length || 0}
                    </p>
                  </div>
                  <div className="p-3 bg-blue-100 rounded-full">
                    <ClipboardList className="h-6 w-6 text-blue-600" />
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-slate-600">Formulários Ativos</p>
                    <p className="text-2xl font-bold text-green-600">
                      {surveys?.filter(s => s.isActive).length || 0}
                    </p>
                  </div>
                  <div className="p-3 bg-green-100 rounded-full">
                    <ClipboardList className="h-6 w-6 text-green-600" />
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-slate-600">Total de Respostas</p>
                    <p className="text-2xl font-bold text-purple-600">
                      {surveys?.reduce((total, survey) => total + survey.responseCount, 0) || 0}
                    </p>
                  </div>
                  <div className="p-3 bg-purple-100 rounded-full">
                    <Users className="h-6 w-6 text-purple-600" />
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Lista de Formulários */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ClipboardList className="h-5 w-5" />
                Formulários Disponíveis
              </CardTitle>
            </CardHeader>
            <CardContent>
              {surveys && surveys.length > 0 ? (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Título</TableHead>
                        <TableHead>Descrição</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Respostas</TableHead>
                        <TableHead>Criado por</TableHead>
                        <TableHead>Data de Criação</TableHead>
                        <TableHead>Ações</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {surveys.map((survey) => (
                        <TableRow key={survey.id}>
                          <TableCell className="font-medium">
                            {survey.title}
                          </TableCell>
                          <TableCell className="max-w-xs">
                            <div className="truncate">
                              {survey.description || 'Sem descrição'}
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge 
                              variant={survey.isActive ? "default" : "secondary"}
                              className={survey.isActive ? "bg-green-100 text-green-800" : "bg-gray-100 text-gray-800"}
                            >
                              {survey.isActive ? 'Ativo' : 'Inativo'}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <Users className="h-4 w-4 text-gray-500" />
                              <span className="font-semibold text-blue-600">
                                {survey.responseCount}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell>
                            {survey.createdByUser?.name || 'Sistema'}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2 text-sm text-gray-600">
                              <Calendar className="h-4 w-4" />
                              {formatDateTime(survey.createdAt)}
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <Link href={`/formularios/${survey.id}`}>
                                <Button variant="outline" size="sm" className="flex items-center gap-2">
                                  <Eye className="h-4 w-4" />
                                  Ver Detalhes
                                </Button>
                              </Link>
                              <Button
                                variant="outline"
                                size="sm"
                                disabled={changingStatusId !== null}
                                aria-label={`${survey.isActive ? 'Desativar' : 'Ativar'} ${survey.title}`}
                                onClick={() => void changeStatus(survey)}
                              >
                                {changingStatusId === survey.id ? 'Salvando...' : survey.isActive ? 'Desativar' : 'Ativar'}
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <div className="text-center py-12">
                  <ClipboardList className="h-16 w-16 text-gray-300 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-gray-900 mb-2">
                    Nenhum formulário encontrado
                  </h3>
                  <p className="text-gray-500">
                    Não há formulários cadastrados no sistema.
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}