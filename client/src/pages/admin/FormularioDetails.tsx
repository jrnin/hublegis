import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRoute } from 'wouter';
import { Helmet } from 'react-helmet';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { 
  ClipboardList, 
  ArrowLeft, 
  Users, 
  Calendar, 
  RefreshCw, 
  Download,
  Eye,
  Globe,
  BarChart3,
  Activity
} from 'lucide-react';
import { Link } from 'wouter';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { useToast } from '@/hooks/use-toast';

interface Survey {
  id: number;
  title: string;
  description: string;
  surveyJson: any;
  isActive: boolean;
  createdAt: string;
  createdByUser: {
    name: string;
  };
}

interface SurveyResponse {
  id: number;
  respostas: any;
  ipAddress: string;
  userAgent: string;
  dataSubmissao: string;
}

interface ResponseStats {
  totalResponses: number;
  responsesToday: number;
  responsesThisWeek: number;
  responsesThisMonth: number;
  averagePerDay: number;
}

export default function FormularioDetails() {
  const [match, params] = useRoute('/formularios/:id');
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const surveyId = params?.id;

  const { data: survey, isLoading: surveyLoading } = useQuery<Survey>({
    queryKey: [`/api/surveys/${surveyId}`],
    enabled: !!surveyId
  });

  const { data: responses, isLoading: responsesLoading, refetch } = useQuery<SurveyResponse[]>({
    queryKey: [`/api/surveys/${surveyId}/responses`],
    enabled: !!surveyId,
    refetchInterval: 5000 // Refetch every 5 seconds for real-time updates
  });

  const { data: stats, isLoading: statsLoading } = useQuery<ResponseStats>({
    queryKey: [`/api/surveys/${surveyId}/stats`],
    enabled: !!surveyId,
    refetchInterval: 10000 // Refetch stats every 10 seconds
  });

  const formatDate = (dateString: string) => {
    return format(new Date(dateString), "dd 'de' MMMM 'de' yyyy", { locale: ptBR });
  };

  const copyPublicUrl = async () => {
    if (!survey) return;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/public/formularios/${survey.id}`);
      toast({ title: "Link copiado", description: "O endereço deste formulário foi copiado." });
    } catch {
      toast({
        title: "Não foi possível copiar",
        description: "Selecione e copie o endereço exibido abaixo.",
        variant: "destructive",
      });
    }
  };

  const formatDateTime = (dateString: string) => {
    return format(new Date(dateString), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR });
  };

  const renderResponseValue = (value: any) => {
    if (Array.isArray(value)) {
      return value.join(', ');
    }
    if (typeof value === 'object' && value !== null) {
      return JSON.stringify(value, null, 2);
    }
    return String(value);
  };

  const refreshData = () => {
    refetch();
    queryClient.invalidateQueries({ queryKey: [`/api/surveys/${surveyId}/stats`] });
  };

  if (!match) {
    return <div>Formulário não encontrado</div>;
  }

  if (surveyLoading || !survey) {
    return (
      <div className="py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 md:px-8">
          <div className="animate-pulse">
            <div className="h-8 bg-gray-200 rounded w-1/3 mb-4"></div>
            <div className="h-64 bg-gray-200 rounded"></div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <Helmet>
        <title>{survey.title} - Formulários - Sistema Legislativo</title>
      </Helmet>
      
      <div className="py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 md:px-8">
          {/* Header */}
          <div className="flex items-center gap-4 mb-8">
            <Link href="/formularios">
              <Button variant="outline" size="sm">
                <ArrowLeft className="h-4 w-4 mr-2" />
                Voltar
              </Button>
            </Link>
            <div className="flex-1">
              <h1 className="text-3xl font-bold gradient-heading flex items-center gap-3">
                <ClipboardList className="h-8 w-8 text-blue-600" />
                {survey.title}
              </h1>
              <p className="mt-1 text-slate-500">
                {survey.description || 'Detalhes do formulário e respostas'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" onClick={refreshData}>
                <RefreshCw className="h-4 w-4 mr-2" />
                Atualizar
              </Button>
              <Badge 
                variant={survey.isActive ? "default" : "secondary"}
                className={survey.isActive ? "bg-green-100 text-green-800" : "bg-gray-100 text-gray-800"}
              >
                {survey.isActive ? 'Ativo' : 'Inativo'}
              </Badge>
            </div>
          </div>

          <Tabs defaultValue="overview" className="space-y-6">
            <TabsList className="grid w-full grid-cols-4">
              <TabsTrigger value="overview" className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4" />
                Visão Geral
              </TabsTrigger>
              <TabsTrigger value="responses" className="flex items-center gap-2">
                <Users className="h-4 w-4" />
                Respostas ({responses?.length || 0})
              </TabsTrigger>
              <TabsTrigger value="structure" className="flex items-center gap-2">
                <Eye className="h-4 w-4" />
                Estrutura
              </TabsTrigger>
              <TabsTrigger value="public" className="flex items-center gap-2">
                <Globe className="h-4 w-4" />
                Acesso Público
              </TabsTrigger>
            </TabsList>

            {/* Visão Geral */}
            <TabsContent value="overview">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6 mb-8">
                <Card>
                  <CardContent className="p-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-slate-600">Total</p>
                        <p className="text-2xl font-bold text-blue-600">
                          {stats?.totalResponses || responses?.length || 0}
                        </p>
                      </div>
                      <Users className="h-6 w-6 text-blue-600" />
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="p-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-slate-600">Hoje</p>
                        <p className="text-2xl font-bold text-green-600">
                          {stats?.responsesToday || 0}
                        </p>
                      </div>
                      <Calendar className="h-6 w-6 text-green-600" />
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="p-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-slate-600">Esta Semana</p>
                        <p className="text-2xl font-bold text-purple-600">
                          {stats?.responsesThisWeek || 0}
                        </p>
                      </div>
                      <Activity className="h-6 w-6 text-purple-600" />
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="p-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-slate-600">Este Mês</p>
                        <p className="text-2xl font-bold text-orange-600">
                          {stats?.responsesThisMonth || 0}
                        </p>
                      </div>
                      <BarChart3 className="h-6 w-6 text-orange-600" />
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="p-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-slate-600">Média/Dia</p>
                        <p className="text-2xl font-bold text-slate-600">
                          {stats?.averagePerDay?.toFixed(1) || '0.0'}
                        </p>
                      </div>
                      <Activity className="h-6 w-6 text-slate-600" />
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Informações do Formulário */}
              <Card>
                <CardHeader>
                  <CardTitle>Informações do Formulário</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                      <h4 className="font-semibold text-slate-700 mb-2">Detalhes</h4>
                      <div className="space-y-2 text-sm">
                        <div><strong>Criado por:</strong> {survey.createdByUser?.name || 'Sistema'}</div>
                        <div><strong>Data de criação:</strong> {formatDateTime(survey.createdAt)}</div>
                        <div><strong>Status:</strong> {survey.isActive ? 'Ativo' : 'Inativo'}</div>
                      </div>
                    </div>
                    <div>
                      <h4 className="font-semibold text-slate-700 mb-2">Descrição</h4>
                      <p className="text-sm text-slate-600">
                        {survey.description || 'Nenhuma descrição fornecida.'}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* Respostas */}
            <TabsContent value="responses">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center justify-between">
                    <span className="flex items-center gap-2">
                      <Users className="h-5 w-5" />
                      Respostas em Tempo Real
                    </span>
                    <Badge variant="outline">
                      {responses?.length || 0} respostas
                    </Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {responsesLoading ? (
                    <div className="animate-pulse space-y-4">
                      {[...Array(3)].map((_, i) => (
                        <div key={i} className="h-16 bg-gray-200 rounded"></div>
                      ))}
                    </div>
                  ) : responses && responses.length > 0 ? (
                    <div className="overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>ID</TableHead>
                            <TableHead>Data/Hora</TableHead>
                            <TableHead>IP</TableHead>
                            <TableHead>Respostas</TableHead>
                            <TableHead>Ações</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {responses.map((response) => (
                            <TableRow key={response.id}>
                              <TableCell className="font-mono text-sm">
                                #{response.id}
                              </TableCell>
                              <TableCell>
                                {formatDateTime(response.dataSubmissao)}
                              </TableCell>
                              <TableCell className="font-mono text-sm">
                                {response.ipAddress}
                              </TableCell>
                              <TableCell className="max-w-md">
                                <div className="space-y-1">
                                  {Object.entries(response.respostas).map(([key, value]) => (
                                    <div key={key} className="text-sm">
                                      <strong>{key}:</strong> {renderResponseValue(value)}
                                    </div>
                                  ))}
                                </div>
                              </TableCell>
                              <TableCell>
                                <Button variant="outline" size="sm">
                                  <Eye className="h-4 w-4 mr-2" />
                                  Ver Detalhes
                                </Button>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  ) : (
                    <div className="text-center py-12">
                      <Users className="h-16 w-16 text-gray-300 mx-auto mb-4" />
                      <h3 className="text-lg font-medium text-gray-900 mb-2">
                        Nenhuma resposta ainda
                      </h3>
                      <p className="text-gray-500">
                        As respostas aparecerão aqui quando os usuários enviarem o formulário.
                      </p>
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {/* Estrutura */}
            <TabsContent value="structure">
              <Card>
                <CardHeader>
                  <CardTitle>Estrutura do Formulário</CardTitle>
                </CardHeader>
                <CardContent>
                  <pre className="bg-slate-50 p-4 rounded-lg overflow-auto text-sm">
                    {JSON.stringify(survey.surveyJson, null, 2)}
                  </pre>
                </CardContent>
              </Card>
            </TabsContent>

            {/* Acesso Público */}
            <TabsContent value="public">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Globe className="h-5 w-5" />
                    Acesso Público
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div>
                      <h4 className="font-semibold text-slate-700 mb-2">URL Pública</h4>
                      <div className="flex flex-wrap items-center gap-2">
                        <code className="bg-slate-100 px-3 py-2 rounded-md text-sm flex-1 min-w-0 break-all">
                          {window.location.origin}/public/formularios/{survey.id}
                        </code>
                        <Button variant="outline" size="sm" onClick={() => void copyPublicUrl()}>
                          <Download className="h-4 w-4 mr-2" />
                          Copiar
                        </Button>
                        <Button asChild variant="outline" size="sm">
                          <a href={`/public/formularios/${survey.id}`} target="_blank" rel="noopener noreferrer">
                            <Eye className="h-4 w-4 mr-2" />
                            Abrir formulário
                          </a>
                        </Button>
                      </div>
                      <p className="text-sm text-slate-500 mt-2">
                        Esta URL permite que usuários acessem e respondam ao formulário publicamente.
                      </p>
                      {!survey.isActive && (
                        <p className="text-sm text-amber-700 mt-2">
                          Este formulário está inativo. Ative-o na lista de formulários para receber respostas.
                        </p>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </>
  );
}