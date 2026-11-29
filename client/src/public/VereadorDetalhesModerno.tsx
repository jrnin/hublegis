import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useParams, Link } from 'wouter';
import { Card, CardHeader, CardContent, CardTitle } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Loader2, ArrowLeft, Mail, Phone, MapPin, Calendar, GraduationCap, Briefcase, Award, FileText, Users, Building2, Download, ExternalLink, TrendingUp, CheckCircle, XCircle, Minus, BarChart3, Lightbulb, Scale, ChevronLeft, ChevronRight } from 'lucide-react';
import { getInitials } from '@/lib/utils';
import { Helmet } from 'react-helmet';
import texturaUrl from '@/assets/textura.jpg';
import { PieChart, Pie, Cell, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts';

interface Councilor {
  id: string;
  name: string;
  slug?: string;
  profileImageUrl?: string;
  email: string;
  role: string;
  occupation?: string;
  education?: string;
  partido?: string;
  phone?: string;
  address?: string;
  birthDate?: string;
  active?: boolean;
}

interface Document {
  id: number;
  title: string;
  type: string;
  date: string;
  status: string;
}

interface Activity {
  id: number;
  title: string;
  type: string;
  date: string;
  description: string;
}

interface CouncilorNews {
  id: number;
  title: string;
  excerpt: string;
  imageUrl?: string | null;
  publishedAt?: string | null;
}

interface CouncilorMetrics {
  attendance: {
    totalEvents: number;
    presentEvents: number;
    absences: number;
    attendanceRate: number;
  };
  voting: {
    totalVotes: number;
    favorableVotes: number;
    unfavorableVotes: number;
    abstentions: number;
  };
  activities: {
    totalActivities: number;
    activitiesByType: Array<{ type: string; count: number }>;
  };
  monthlyAttendance: Array<{ month: string; present: number; total: number }>;
}

// Componente para exibir atividades por tipo
interface ActivitiesByTypeTabProps {
  councilorId: string;
  activityType: string;
}

function ActivitiesByTypeTab({ councilorId, activityType }: ActivitiesByTypeTabProps) {
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 4;

  const { data: activities = [], isLoading } = useQuery({
    queryKey: [`/api/public/councilors/${councilorId}/activities/type/${activityType}`],
    enabled: !!councilorId,
  });

  if (isLoading) {
    return (
      <div className="text-center py-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-600 mx-auto"></div>
        <p className="mt-2 text-gray-600">Carregando {activityType.toLowerCase()}s...</p>
      </div>
    );
  }

  if (!Array.isArray(activities) || activities.length === 0) {
    return (
      <div className="text-center py-8 text-gray-500">
        <XCircle className="h-12 w-12 mx-auto mb-2 text-gray-300" />
        <p>Nenhuma {activityType.toLowerCase()} encontrada</p>
      </div>
    );
  }

  // Cálculos de paginação
  const totalPages = Math.ceil(activities.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const currentActivities = activities.slice(startIndex, endIndex);

  const goToPage = (page: number) => {
    setCurrentPage(page);
  };

  const goToPrevious = () => {
    if (currentPage > 1) {
      setCurrentPage(currentPage - 1);
    }
  };

  const goToNext = () => {
    if (currentPage < totalPages) {
      setCurrentPage(currentPage + 1);
    }
  };

  return (
    <div className="space-y-4">
      {/* Lista de atividades */}
      <div className="space-y-4">
        {currentActivities.map((activity: any) => (
          <div key={activity.id} className="border-l-4 border-green-500 pl-4 py-3 flex items-start justify-between">
            <div className="flex-1">
              <h4 className="text-sm font-semibold text-gray-900">{activity.description}</h4>
              <p className="text-sm text-gray-600 mb-2">
                {activity.activityType} Nº {activity.activityNumber}/{new Date(activity.activityDate).getFullYear()} • {
                  activity.activityDate ? 
                  new Date(activity.activityDate).toLocaleDateString('pt-BR') : 
                  'Data não informada'
                }
              </p>
              <Badge className={
                activity.situacao === 'Aprovado' ? 'bg-green-100 text-green-800' :
                activity.situacao === 'Rejeitado' ? 'bg-red-100 text-red-800' :
                activity.situacao === 'Em tramitação' ? 'bg-blue-100 text-blue-800' :
                'bg-green-100 text-black-800'
              }>
                {activity.situacao || 'Em análise'}
              </Badge>
            </div>
            {activity.filePath && (
              <a 
                href={`/api/public/activities/${activity.id}/download`}
                target="_blank"
                rel="noopener noreferrer"
                className="ml-4"
              >
                <Button variant="outline" size="sm" className="bg-white hover:bg-gray-50">
                  <Download className="h-4 w-4 mr-2" />
                  Download
                </Button>
              </a>
            )}
          </div>
        ))}
      </div>

      {/* Controles de paginação */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-4 border-t">
          <div className="text-sm text-gray-600">
            Mostrando {startIndex + 1}-{Math.min(endIndex, activities.length)} de {activities.length} registros
          </div>
          
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={goToPrevious}
              disabled={currentPage === 1}
              className="flex items-center gap-1"
            >
              <ChevronLeft className="h-4 w-4" />
              Anterior
            </Button>
            
            <div className="flex items-center gap-1">
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                <Button
                  key={page}
                  variant={page === currentPage ? "default" : "outline"}
                  size="sm"
                  onClick={() => goToPage(page)}
                  className="min-w-[32px]"
                >
                  {page}
                </Button>
              ))}
            </div>
            
            <Button
              variant="outline"
              size="sm"
              onClick={goToNext}
              disabled={currentPage === totalPages}
              className="flex items-center gap-1"
            >
              Próxima
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function VereadorDetalhesModerno() {
  const { slug } = useParams<{ slug: string }>();

  // Buscar dados do vereador
  const { data: councilor, isLoading, error } = useQuery<Councilor>({
    queryKey: [`/api/public/councilors/${slug}`],
  });

  // Buscar documentos relacionados ao vereador
  const { data: documents = [], isLoading: isDocumentsLoading } = useQuery({
    queryKey: [`/api/public/councilors/${councilor?.id}/documents`],
    enabled: !!councilor?.id,
  });

  // Buscar atividades legislativas do vereador
  const { data: activities = [], isLoading: isActivitiesLoading } = useQuery({
    queryKey: [`/api/public/councilors/${councilor?.id}/activities`],
    enabled: !!councilor?.id,
  });

  // Buscar comissões do vereador
  const { data: commissions = [], isLoading: isCommissionsLoading } = useQuery({
    queryKey: [`/api/public/councilors/${councilor?.id}/committees`],
    enabled: !!councilor?.id,
  });

  // Buscar métricas do vereador
  const { data: metrics, isLoading: isMetricsLoading } = useQuery<CouncilorMetrics>({
    queryKey: [`/api/public/councilors/${councilor?.id}/metrics`],
    enabled: !!councilor?.id,
  });

  const { data: councilorNews = [], isLoading: isNewsLoading, isError: isNewsError, refetch: refetchNews } = useQuery<CouncilorNews[]>({
    queryKey: [`/api/public/councilors/${councilor?.id}/news`],
    enabled: !!councilor?.id,
  });

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-green-600" />
      </div>
    );
  }

  if (error || !councilor) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-gray-900 mb-4">Vereador não encontrado</h1>
          <Link href="/vereadores">
            <Button variant="outline">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Voltar para lista de vereadores
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <>
      <Helmet>
        <title>{councilor.name} | Vereadores | Sistema Legislativo</title>
        <meta name="description" content={`Perfil do(a) vereador(a) ${councilor.name}. Conheça sua trajetória, proposições e trabalho em prol da cidade.`} />
      </Helmet>

      {/* Hero Section com textura geométrica */}
      <div className="relative overflow-hidden">
        {/* Background com textura */}
        <div 
          className="absolute inset-0 opacity-90"
          style={{
            backgroundImage: `url(${texturaUrl})`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            backgroundRepeat: 'no-repeat'
          }}
        />
        
        {/* Overlay gradiente */}
        <div className="absolute inset-0 opacity-95" style={{ background: 'var(--public-hero-gradient)' }} />
        
        {/* Formas geométricas decorativas */}
        <div className="absolute inset-0 overflow-hidden">
          <div className="absolute top-10 left-10 w-32 h-32 bg-white/10 rounded-full blur-xl" />
          <div className="absolute top-20 right-20 w-24 h-24 bg-white/5 rounded-lg rotate-45" />
          <div className="absolute bottom-20 left-1/4 w-16 h-16 bg-white/10 rounded-full" />
          <div className="absolute bottom-10 right-1/3 w-20 h-20 bg-white/5 rounded-lg rotate-12" />
        </div>

        <div className="relative z-10 max-w-7xl mx-auto px-4 py-12">
          <div className="flex flex-col lg:flex-row items-center lg:items-start gap-8">
            {/* Avatar */}
            <div className="flex-shrink-0">
              <Avatar className="rounded-xl w-48 h-48 border-1 border-white/30 shadow-2xl">
                <AvatarImage src={councilor.profileImageUrl} />
                <AvatarFallback className="bg-green-600 text-white text-2xl font-bold">
                  {getInitials(councilor.name)}
                </AvatarFallback>
              </Avatar>
            </div>
            
            {/* Informações básicas ao lado da imagem */}
            <div className="flex-1 text-center lg:text-left">
              <div className="space-y-3">
                <div>
                  <h1 className="text-3xl lg:text-4xl font-bold text-white mb-1">{councilor.name}</h1>
                  
                </div>
                
                <div className="flex flex-wrap gap-3 justify-center lg:justify-start">
                  {councilor.partido && (
                    <Badge className="bg-white/20 text-white border-white/30 px-3 py-1">
                      {councilor.partido}
                    </Badge>
                  )}
                  
                  {councilor.occupation && (
                    <Badge className="bg-white/15 text-white border-white/20 px-3 py-1">
                      {councilor.occupation}
                    </Badge>
                  )}
                  

                </div>
              </div>
            </div>

            {/* Cards de estatísticas */}
            <div className="grid grid-cols-3 gap-4">
              <Card className="bg-white/20 backdrop-blur-sm border-white/30 text-center">
                <CardContent className="p-4">
                  <FileText className="h-6 w-6 text-white mx-auto mb-1" />
                  <div className="text-xl font-bold text-white">{Array.isArray(documents) ? documents.length : 0}</div>
                  <div className="text-xs text-green-100">Documentos</div>
                </CardContent>
              </Card>
              
              <Card className="bg-white/20 backdrop-blur-sm border-white/30 text-center">
                <CardContent className="p-4">
                  <Award className="h-6 w-6 text-white mx-auto mb-1" />
                  <div className="text-xl font-bold text-white">{Array.isArray(activities) ? activities.length : 0}</div>
                  <div className="text-xs text-green-100">Atividades</div>
                </CardContent>
              </Card>
              
              <Card className="bg-white/20 backdrop-blur-sm border-white/30 text-center">
                <CardContent className="p-4">
                  <Users className="h-6 w-6 text-white mx-auto mb-1" />
                  <div className="text-xl font-bold text-white">{Array.isArray(commissions) ? commissions.length : 0}</div>
                  <div className="text-xs text-green-100">Comissões</div>
                </CardContent>
              </Card>
              <Link href="/vereadores">
                <Button variant="ghost" className="text-white hover:bg-white/20 border border-white/30">
                  <ArrowLeft className="h-4 w-4 mr-2" />
                  Voltar
                </Button>
              </Link>
              
            </div>
          </div>
        </div>

        {/* Botão voltar 
        <div className="absolute top-2 right-8 z-20">
          <Link href="/vereadores">
            <Button variant="ghost" className="text-white hover:bg-white/20 border border-white/30">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Voltar
            </Button>
          </Link>
        </div>  */}


        
      </div>



      {/* Conteúdo principal */}
      <div className="max-w-7xl mx-auto px-4 py-12">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          {/* Coluna esquerda - Informações pessoais */}
          <div className="space-y-6">
            <Card className="shadow-lg border-l-4 border-l-green-600">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-green-800">
                  <Building2 className="h-5 w-5" />
                  Informações de Contato
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
                  <Mail className="h-5 w-5 text-green-600" />
                  <div>
                    <p className="text-sm text-gray-600">E-mail</p>
                    <a href={`mailto:${councilor.email}`} className="text-green-700 hover:underline font-normal">
                      {councilor.email}
                    </a>
                  </div>
                </div>
                
                {councilor.phone && (
                  <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
                    <Phone className="h-5 w-5 text-green-600" />
                    <div>
                      <p className="text-sm text-gray-600">Telefone</p>
                      <a href={`tel:${councilor.phone}`} className="text-green-700 hover:underline font-medium">
                        {councilor.phone}
                      </a>
                    </div>
                  </div>
                )}
                
                {councilor.partido && (
                  <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
                    <MapPin className="h-5 w-5 text-green-600" />
                    <div>
                      <p className="text-sm text-gray-600">Partido</p>
                      <p className="text-gray-900 font-normal">{councilor.partido}</p>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Informações pessoais */}
            <Card className="shadow-lg border-l-4 border-l-[#0B663C]">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-[#0B663C]">
                  <GraduationCap className="h-5 w-5" />
                  Informações Pessoais
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* {councilor.birthDate && (
                  <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
                    <Calendar className="h-5 w-5 text-[#0B663C]" />
                    <div>
                      <p className="text-sm text-gray-600">Data de Nascimento</p>
                      <p className="text-gray-900 font-medium">
                        {new Date(councilor.birthDate).toLocaleDateString('pt-BR')}
                      </p>
                    </div>
                  </div>
                )} */}
                
                {councilor.education && (
                  <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
                    <GraduationCap className="h-5 w-5 text-[#0B663C]" />
                    <div>
                      <p className="text-sm text-gray-600">Formação</p>
                      <p className="text-gray-900 font-medium">{councilor.education}</p>
                    </div>
                  </div>
                )}
                
                {councilor.occupation && (
                  <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
                    <Briefcase className="h-5 w-5 text-[#0B663C]" />
                    <div>
                      <p className="text-sm text-gray-600">Ocupação</p>
                      <p className="text-gray-900 font-medium">{councilor.occupation}</p>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Coluna direita - Documentos e Atividades */}
          <div className="lg:col-span-2 space-y-6">
            
            

            {/* Atividades por Categoria */}
            <Card className="shadow-lg">
              <CardHeader>
                
              </CardHeader>
              <CardContent>
                <Tabs defaultValue="indicacoes" className="w-full">
                  <TabsList className="grid w-full grid-cols-4 ">
                    <TabsTrigger value="indicacoes" className="flex items-center gap-2 ">
                      <Lightbulb className="h-4 w-4" />
                      Indicações
                    </TabsTrigger>
                    <TabsTrigger value="requerimentos" className="flex items-center gap-2">
                      <FileText className="h-4 w-4" />
                      Requerimentos
                    </TabsTrigger>
                    <TabsTrigger value="mocao" className="flex items-center gap-2">
                      <Scale className="h-4 w-4" />
                      Moção
                    </TabsTrigger>
                    <TabsTrigger value="projeto-de-lei" className="flex items-center gap-2">
                      <Scale className="h-4 w-4" />
                      Projeto de Lei
                    </TabsTrigger>
                  </TabsList>

                  <TabsContent value="indicacoes" className="space-y-4 mt-4">
                    <ActivitiesByTypeTab councilorId={councilor?.id!} activityType="Indicação" />
                  </TabsContent>

                  <TabsContent value="requerimentos" className="space-y-4 mt-4">
                    <ActivitiesByTypeTab councilorId={councilor?.id!} activityType="Requerimento" />
                  </TabsContent>

                  <TabsContent value="mocao" className="space-y-4 mt-4">
                    <ActivitiesByTypeTab councilorId={councilor?.id!} activityType="Moção" />
                  </TabsContent>

                  <TabsContent value="projeto-de-lei" className="space-y-4 mt-4">
                    <ActivitiesByTypeTab councilorId={councilor?.id!} activityType="Projeto de Lei" />
                  </TabsContent>
                </Tabs>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      <section className="mx-auto max-w-7xl px-4 pb-12" aria-labelledby="councilor-news-title">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[.16em] text-[#728579]">Cobertura pública</p>
            <h2 id="councilor-news-title" className="mt-1 text-2xl font-bold text-[#26382f]">Notícias relacionadas</h2>
            <p className="mt-1 text-sm text-[#6e7b72]">Publicações do portal que mencionam {councilor.name}.</p>
          </div>
          {!isNewsLoading && !isNewsError && councilorNews.length > 0 && <span className="rounded-full bg-[#eaf0e8] px-3 py-1 text-sm font-semibold text-[#315f4a]">{councilorNews.length} {councilorNews.length === 1 ? "notícia" : "notícias"}</span>}
        </div>
        {isNewsLoading ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3" aria-label="Carregando notícias relacionadas">
            {[1, 2, 3].map((item) => <div key={item} className="h-56 animate-pulse rounded-2xl bg-[#e7ece5]" />)}
          </div>
        ) : isNewsError ? (
          <div role="alert" className="rounded-2xl border border-[#e7c990] bg-[#fff9ed] p-5 text-sm text-[#755922]">
            Não foi possível carregar as notícias relacionadas.
            <Button variant="outline" size="sm" className="ml-3" onClick={() => refetchNews()}>Tentar novamente</Button>
          </div>
        ) : councilorNews.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#d7ded8] bg-[#f8faf6] px-5 py-8 text-center text-sm text-[#718078]">Ainda não há notícias publicadas relacionadas a este vereador.</div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {councilorNews.map((article) => (
              <Link key={article.id} href={`/noticias/${article.id}`} className="group overflow-hidden rounded-2xl border border-[#dfe5de] bg-[#fffefa] transition-colors hover:border-[#a9bda9]">
                {article.imageUrl ? <img src={article.imageUrl} alt="" className="h-44 w-full object-cover" /> : <div className="grid h-44 place-items-center bg-[#eaf0e8] text-[#68806f]"><FileText className="h-9 w-9" /></div>}
                <div className="p-5">
                  {article.publishedAt && <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-[#77877c]"><Calendar className="h-3.5 w-3.5" />{new Date(article.publishedAt).toLocaleDateString("pt-BR")}</p>}
                  <h3 className="line-clamp-2 font-semibold text-[#26382f] group-hover:text-[#315f4a]">{article.title}</h3>
                  <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-[#6e7b72]">{article.excerpt}</p>
                  <span className="mt-4 inline-block text-sm font-semibold text-[#315f4a]">Ler notícia <span aria-hidden="true">→</span></span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Métricas de Desempenho - Movida para o final */}
      {metrics && !isMetricsLoading && (
        <div className="bg-gray-50 py-8">
          <div className="max-w-7xl mx-auto px-4">
            <h2 className="text-2xl font-bold text-gray-900 mb-6 text-center">Métricas de Desempenho</h2>
            
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
              {/* Métricas de Presença */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center">
                    <CheckCircle className="h-5 w-5 mr-2 text-green-600" />
                    Presença em Eventos
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 gap-4 mb-4">
                    <div className="text-center">
                      <div className="text-2xl font-bold text-green-600">{metrics.attendance.presentEvents}</div>
                      <div className="text-sm text-gray-600">Presentes</div>
                    </div>
                    <div className="text-center">
                      <div className="text-2xl font-bold text-red-600">{metrics.attendance.absences}</div>
                      <div className="text-sm text-gray-600">Ausências</div>
                    </div>
                  </div>
                  
                  <div className="mb-4">
                    <div className="flex justify-between text-sm text-gray-600 mb-1">
                      <span>Taxa de Presença</span>
                      <span>{metrics.attendance.attendanceRate.toFixed(1)}%</span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div 
                        className="bg-green-600 h-2 rounded-full transition-all duration-300" 
                        style={{ width: `${metrics.attendance.attendanceRate}%` }}
                      />
                    </div>
                  </div>
                  
                  {metrics.monthlyAttendance.length > 0 && (
                    <div className="mt-4">
                      <h4 className="text-sm font-medium text-gray-700 mb-2">Presença Mensal</h4>
                      <ResponsiveContainer width="100%" height={200}>
                        <BarChart data={metrics.monthlyAttendance}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="month" />
                          <YAxis />
                          <Tooltip />
                          <Bar dataKey="present" fill="#16a34a" name="Presente" />
                          <Bar dataKey="total" fill="#dc2626" name="Total" />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Métricas de Votação */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center">
                    <BarChart3 className="h-5 w-5 mr-2 text-[#0B663C]" />
                    Votações em Atividades
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-3 gap-3 mb-4">
                    <div className="text-center">
                      <div className="text-xl font-bold text-[#0B663C]">{metrics.voting.totalVotes}</div>
                      <div className="text-xs text-gray-600">Total de Votos</div>
                    </div>
                    <div className="text-center">
                      <div className="text-xl font-bold text-green-600">{metrics.voting.favorableVotes}</div>
                      <div className="text-xs text-gray-600">Favorável</div>
                    </div>
                    <div className="text-center">
                      <div className="text-xl font-bold text-red-600">{metrics.voting.unfavorableVotes}</div>
                      <div className="text-xs text-gray-600">Contrário</div>
                    </div>
                  </div>
                  
                  {metrics.voting.totalVotes > 0 && (
                    <div className="mt-4">
                      <h4 className="text-sm font-medium text-gray-700 mb-2">Distribuição de Votos</h4>
                      <ResponsiveContainer width="100%" height={200}>
                        <PieChart>
                          <Pie
                            data={[
                              { name: 'Favorável', value: metrics.voting.favorableVotes, fill: '#16a34a' },
                              { name: 'Contrário', value: metrics.voting.unfavorableVotes, fill: '#dc2626' }
                            ].filter(item => item.value > 0)}
                            cx="50%"
                            cy="50%"
                            innerRadius={40}
                            outerRadius={80}
                            dataKey="value"
                          >
                            {[
                              { name: 'Favorável', value: metrics.voting.favorableVotes, fill: '#16a34a' },
                              { name: 'Contrário', value: metrics.voting.unfavorableVotes, fill: '#dc2626' }
                            ].filter(item => item.value > 0).map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={entry.fill} />
                            ))}
                          </Pie>
                          <Tooltip />
                          <Legend />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                  
                  {metrics.voting.totalVotes === 0 && (
                    <div className="text-center py-8 text-gray-500">
                      <XCircle className="h-12 w-12 mx-auto mb-2 text-gray-300" />
                      <p>Nenhuma votação registrada</p>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Atividades por Tipo */}
            {metrics.activities.activitiesByType.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center">
                    <TrendingUp className="h-5 w-5 mr-2 text-[#169E58]" />
                    Atividades por Tipo
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                      <h4 className="text-sm font-medium text-gray-700 mb-3">Total: {metrics.activities.totalActivities} atividades</h4>
                      <div className="space-y-2">
                        {metrics.activities.activitiesByType.map((item, index) => (
                          <div key={index} className="flex justify-between items-center p-2 bg-gray-50 rounded">
                            <span className="text-sm font-medium">{item.type}</span>
                            <Badge variant="secondary">{item.count}</Badge>
                          </div>
                        ))}
                      </div>
                    </div>
                    
                    <div>
                      <ResponsiveContainer width="100%" height={250}>
                        <PieChart>
                          <Pie
                            data={metrics.activities.activitiesByType}
                            cx="50%"
                            cy="50%"
                            outerRadius={80}
                            dataKey="count"
                            label={({ type, count }) => `${type}: ${count}`}
                          >
                            {metrics.activities.activitiesByType.map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={`hsl(${index * 137.5 % 360}, 70%, 50%)`} />
                            ))}
                          </Pie>
                          <Tooltip />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}
    </>
  );
}