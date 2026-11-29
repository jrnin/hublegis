import React, { useState, useRef, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'wouter';
import { Helmet } from 'react-helmet';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { 
  Calendar, 
  FileText, 
  Users, 
  Zap,
  Gavel,
  FileSearch,
  Building,
  PieChart,
  ChevronRight,
  ArrowRight,
  Volume2,
  VolumeX,
  Facebook,
  Twitter,
  Instagram,
  Youtube,
  CloudSun,
  CloudRain,
  Cloud,
  Sun,
  Umbrella,
  Thermometer,
  Loader2,
  Clock,
  Eye,
  Users2,
  MapPin,
  Home,
  GraduationCap,
  Heart,
  Briefcase,
  Scissors,
  Car,
  CreditCard,
  AlertTriangle,
  FolderOpen,
  Newspaper,
  Theater,
  Edit,
  Shield,
  FileCheck,
  DollarSign,
  CreditCard as Payment,
  UserCheck,
  Clock as Time,
  Globe,
  Building2,
  FileBarChart,
  TrendingUp,
  Vote,
  MessageCircle,
  HandHeart
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from "@/components/ui/carousel";
import WeatherWidget from "@/components/WeatherWidget";
import YouTubeVideosWidget from "@/components/YouTubeVideosWidget";
import logoPath from "@assets/BRASAO SAO JOAO DAS DUAS PONTES - W_1755563953265.png";

// Função auxiliar para obter iniciais
const getInitials = (name: string) => {
  return name.split(' ').map(n => n[0]).join('').toUpperCase();
};

// Funções para cores dos tipos de evento
const getEventTypeColor = (category: string) => {
  switch (category?.toLowerCase()) {
    case 'sessão ordinária':
    case 'sessao ordinaria':
      return 'bg-blue-50 text-blue-700 border-blue-300 relative';
    case 'sessão extraordinária':
    case 'sessao extraordinaria':
      return 'bg-orange-50 text-orange-700 border-orange-300 relative';
    case 'reunião comissão':
    case 'reuniao comissao':
      return 'bg-purple-50 text-purple-700 border-purple-300 relative';
    default:
      return 'bg-gray-50 text-gray-700 border-gray-300 relative';
  }
};

const getEventTypeDot = (category: string) => {
  switch (category?.toLowerCase()) {
    case 'sessão ordinária':
    case 'sessao ordinaria':
      return 'bg-blue-500';
    case 'sessão extraordinária':
    case 'sessao extraordinaria':
      return 'bg-orange-500';
    case 'reunião comissão':
    case 'reuniao comissao':
      return 'bg-purple-500';
    default:
      return 'bg-gray-500';
  }
};
// Componente para a seção de vereadores com métricas interativas
const CouncilorMetricsSection = () => {
  const [selectedCouncilor, setSelectedCouncilor] = useState(null);
  const [councilorsData, setCouncilorsData] = useState([]);
  const [loading, setLoading] = useState(true);

  // Buscar dados dos vereadores com métricas
  const { data: councilorsWithMetrics, isLoading: metricsLoading } = useQuery({
    queryKey: ['/api/public/councilors-metrics'],
    queryFn: async () => {
      const response = await fetch('/api/public/councilors-metrics');
      if (!response.ok) {
        throw new Error('Erro ao buscar métricas dos vereadores');
      }
      return response.json();
    },
    refetchInterval: 30000, // Refetch a cada 30 segundos
    staleTime: 0, // Dados considerados obsoletos imediatamente
    refetchOnWindowFocus: true, // Refetch quando a janela ganhar foco
    refetchIntervalInBackground: true // Continua refetch em background
  });

  // Selecionar automaticamente o primeiro vereador quando os dados chegarem
  useEffect(() => {
    if (councilorsWithMetrics && councilorsWithMetrics.length > 0 && !selectedCouncilor) {
      setSelectedCouncilor(councilorsWithMetrics[0]);
    }
  }, [councilorsWithMetrics, selectedCouncilor]);

  const formatDate = (dateString: string) => {
    if (!dateString) return '';
    try {
      return format(new Date(dateString), 'dd/MM/yyyy', { locale: ptBR });
    } catch {
      return dateString;
    }
  };

  const getCouncilorPosition = (councilor: any) => {
    // Determinar posição baseado no role ou outras propriedades
    if (councilor.name?.toLowerCase().includes('presidente')) return 'Presidente';
    if (councilor.name?.toLowerCase().includes('vice')) return 'Vice-presidente';
    if (councilor.name?.toLowerCase().includes('secretár')) return '1° Secretário';
    if (councilor.name?.toLowerCase().includes('2° secretár')) return '2° Secretária';
    return '';
  };

  const getPositionBadgeStyle = (position: string) => {
    switch (position) {
      case 'Presidente':
        return 'bg-red-500 text-white';
      case 'Vice-presidente':
        return 'bg-blue-500 text-white';
      case '1° Secretário':
        return 'bg-green-500 text-white';
      case '2° Secretária':
        return 'bg-purple-500 text-white';
      default:
        return 'bg-gray-500 text-white';
    }
  };

  const calculateAge = (birthDate: string) => {
    if (!birthDate) return '';
    try {
      const birth = new Date(birthDate);
      const today = new Date();
      const age = today.getFullYear() - birth.getFullYear();
      const monthDiff = today.getMonth() - birth.getMonth();
      
      if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
        return `${age - 1} anos`;
      }
      return `${age} anos`;
    } catch {
      return '';
    }
  };

  const getActivityColor = (type: string) => {
    switch (type) {
      case 'indicacoes': return 'text-yellow-600';
      case 'requerimentos': return 'text-pink-600';
      case 'oficios': return 'text-green-600';
      case 'emendas': return 'text-purple-600';
      case 'projetosLei': return 'text-teal-600';
      case 'mocoes': return 'text-orange-600';
      default: return 'text-gray-600';
    }
  };

  const getActivityLabel = (type: string) => {
    switch (type) {
      case 'indicacoes': return 'Indicações';
      case 'requerimentos': return 'Requerimentos';
      case 'oficios': return 'Ofícios';
      case 'emendas': return 'Emendas';
      case 'projetosLei': return 'Projetos de Lei';
      case 'mocoes': return 'Moções';
      default: return type;
    }
  };

  return (
    <section className="py-16 bg-white">
      <div className="max-w-7xl mx-auto px-4">
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center space-x-3">
            <Users size={32} className="text-blue-600" />
            <h2 className="text-3xl font-bold text-gray-800">Vereadores</h2>
          </div>
          
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Coluna da Esquerda - Grid de Vereadores */}
          <div className="lg:col-span-2">
            {metricsLoading ? (
              <div className="flex justify-center items-center py-16">
                <Loader2 className="h-12 w-12 animate-spin text-blue-600" />
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {councilorsWithMetrics?.map((councilor: any, index: number) => {
                  const position = getCouncilorPosition(councilor);
                  const isSelected = selectedCouncilor?.id === councilor.id;
                  
                  return (
                    <div
                      key={councilor.id}
                      className={`cursor-pointer transition-all duration-300 ${
                        isSelected ? 'ring-2 ring-blue-500 shadow-lg' : 'hover:shadow-md'
                      }`}
                      onClick={() => setSelectedCouncilor(councilor)}
                    >
                      <Card className={`h-full ${isSelected ? 'border-blue-500' : 'border-gray-200'}`}>
                        <CardContent className="p-4">
                          <div className="relative mb-3">
                            {position && (
                              <Badge 
                                className={`absolute -top-2 left-1/2 transform -translate-x-1/2 z-10 text-xs px-2 py-1 ${getPositionBadgeStyle(position)}`}
                              >
                                {position}
                              </Badge>
                            )}
                            
                            <div className="aspect-[3/4] w-full rounded-lg overflow-hidden relative">
                              {councilor.profileImageUrl ? (
                                <img 
                                  src={councilor.profileImageUrl} 
                                  alt={councilor.name}
                                  className="object-cover w-full h-full"
                                />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center bg-gray-300 text-white text-lg font-bold">
                                  {getInitials(councilor.name)}
                                </div>
                              )}
                              
                              {/* Sobreposição quando selecionado */}
                              {isSelected && (
                                <div className="absolute inset-0 bg-blue-600 bg-opacity-30 flex items-center justify-center">
                                  <div className="bg-white rounded-full p-2 shadow-lg">
                                    <svg className="w-6 h-6 text-blue-600" fill="currentColor" viewBox="0 0 20 20">
                                      <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                                    </svg>
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>
                          
                          <div className="text-center space-y-1">
                            <h3 className="font-semibold text-sm text-gray-800">
                              {councilor.name}
                            </h3>
                            {councilor.partido && (
                              <Badge variant="outline" className="text-xs">
                                {councilor.partido}
                              </Badge>
                            )}
                          </div>
                        </CardContent>
                      </Card>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Coluna da Direita - Painel de Detalhes */}
          <div className="lg:col-span-1">
            {selectedCouncilor ? (
              <Card className="h-full">
                <CardHeader className="pb-4">
                  <div className="text-center">
                    <h3 className="text-lg font-bold text-blue-600">
                      {selectedCouncilor.name}
                    </h3>
                    {selectedCouncilor.partido && (
                      <Badge variant="outline" className="mt-2">
                        {selectedCouncilor.partido}
                      </Badge>
                    )}
                  </div>
                </CardHeader>

                <CardContent className="space-y-6">
                  {/* Informações Pessoais */}
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-gray-600">Nome completo:</span>
                      <span className="font-medium">{selectedCouncilor.name}</span>
                    </div>
                    {selectedCouncilor.birthDate && (
                      <div className="flex justify-between">
                        <span className="text-gray-600">Data de Nascimento:</span>
                        <span className="font-medium">
                          {formatDate(selectedCouncilor.birthDate)} - {calculateAge(selectedCouncilor.birthDate)}
                        </span>
                      </div>
                    )}
                    {selectedCouncilor.city && selectedCouncilor.state && (
                      <div className="flex justify-between">
                        <span className="text-gray-600">Naturalidade:</span>
                        <span className="font-medium">{selectedCouncilor.city}/{selectedCouncilor.state}</span>
                      </div>
                    )}
                    {selectedCouncilor.maritalStatus && (
                      <div className="flex justify-between">
                        <span className="text-gray-600">Estado Civil:</span>
                        <span className="font-medium">{selectedCouncilor.maritalStatus}</span>
                      </div>
                    )}
                    {selectedCouncilor.education && (
                      <div className="flex justify-between">
                        <span className="text-gray-600">Grau de Instrução:</span>
                        <span className="font-medium">{selectedCouncilor.education}</span>
                      </div>
                    )}
                    {selectedCouncilor.occupation && (
                      <div className="flex justify-between">
                        <span className="text-gray-600">Ocupação:</span>
                        <span className="font-medium">{selectedCouncilor.occupation}</span>
                      </div>
                    )}
                  </div>

                  {/* Presença nas Sessões */}
                  <div className="space-y-3">
                    <h4 className="font-semibold text-gray-800">Presença nas sessões:</h4>
                    <div className="text-xs text-gray-500">*exercício de 2025</div>
                    
                    <div className="relative">
                      <div className="flex h-6 rounded-full overflow-hidden bg-gray-200">
                        <div 
                          className="bg-green-500 flex items-center justify-center text-white text-xs font-medium"
                          style={{ width: `${selectedCouncilor.presence?.percentage || 0}%` }}
                        >
                          {selectedCouncilor.presence?.presente || 0}
                        </div>
                        <div 
                          className="bg-yellow-400 flex items-center justify-center text-white text-xs font-medium"
                          style={{ width: `${100 - (selectedCouncilor.presence?.percentage || 0)}%` }}
                        >
                          {selectedCouncilor.presence?.ausente || 0}
                        </div>
                      </div>
                      <div className="flex justify-between mt-1 text-xs text-gray-600">
                        <span>Presente</span>
                        <span>Ausente</span>
                      </div>
                    </div>
                  </div>

                  {/* Atividades Legislativas */}
                  <div className="space-y-3">
                    <h4 className="font-semibold text-gray-800">Atividades Legislativas:</h4>
                    
                    <div className="grid grid-cols-2 gap-3">
                      {Object.entries(selectedCouncilor.activities || {})
                        .filter(([key]) => key !== 'total')
                        .map(([type, count]) => (
                          <div key={type} className="text-center">
                            <div className={`text-2xl font-bold ${getActivityColor(type)}`}>
                              {count}
                            </div>
                            <div className="text-xs text-gray-600">
                              {getActivityLabel(type)}
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>

                  {/* Botão de Contato */}
                  <div className="pt-4 border-t">
                    <p className="text-sm text-gray-600 mb-3">
                      Precisa falar com o(a) vereador(a)?
                    </p>
                    <Button 
                      className="w-full bg-blue-600 hover:bg-blue-700 text-white"
                      onClick={() => window.open('/contato', '_blank')}
                    >
                      Entre em contato →
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <Card className="h-full flex items-center justify-center">
                <CardContent className="text-center py-16">
                  <Users size={48} className="mx-auto text-gray-300 mb-4" />
                  <p className="text-gray-500">
                    Selecione um vereador para ver suas informações e métricas
                  </p>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};

// Componente para exibir as últimas atividades por tipo
const LatestActivitiesByType = () => {
  const { data: activitiesByType, isLoading } = useQuery({
    queryKey: ['/api/public/latest-activities-by-type'],
    queryFn: async () => {
      const response = await fetch('/api/public/latest-activities-by-type');
      if (!response.ok) {
        throw new Error('Erro ao buscar atividades por tipo');
      }
      return response.json();
    },
    refetchInterval: 30000, // Refetch a cada 30 segundos
    staleTime: 0, // Dados considerados obsoletos imediatamente
    refetchOnWindowFocus: true, // Refetch quando a janela ganhar foco
    refetchIntervalInBackground: true // Continua refetch em background
  });

  const formatDate = (dateString: string) => {
    try {
      return format(new Date(dateString), 'dd/MM/yyyy', { locale: ptBR });
    } catch {
      return dateString;
    }
  };

  const getActivityTypeColor = (type: string) => {
    switch (type) {
      case 'Indicação':
        return 'bg-blue-50 text-blue-700 border-blue-200';
      case 'Projeto de Lei':
        return 'bg-green-50 text-green-700 border-green-200';
      case 'Moção':
        return 'bg-purple-50 text-purple-700 border-purple-200';
      default:
        return 'bg-gray-50 text-gray-700 border-gray-200';
    }
  };

  const getActivityTypeIcon = (type: string) => {
    switch (type) {
      case 'Indicação':
        return <FileText className="h-5 w-5" />;
      case 'Projeto de Lei':
        return <Gavel className="h-5 w-5" />;
      case 'Moção':
        return <FileBarChart className="h-5 w-5" />;
      default:
        return <FileText className="h-5 w-5" />;
    }
  };

  const renderActivityCard = (activity: any, type: string) => (
    <Link
      key={activity.id}
      href={`/atividades/${activity.id}`}
      className="block"
    >
      <Card className="p-4 hover:shadow-md transition-all duration-300 cursor-pointer border-l-4 border-l-blue-500">
        <div className="flex items-start justify-between mb-2">
          <div className="flex items-center space-x-2">
            {getActivityTypeIcon(type)}
            <Badge variant="secondary" className={`text-xs ${getActivityTypeColor(type)}`}>
              {type}
            </Badge>
          </div>
          <span className="text-xs text-gray-500">
            {activity.exercicio || '2025'}
          </span>
        </div>
        
        <div className="mb-3">
          <p className="font-medium text-sm text-gray-800 line-clamp-2 mb-1">
            {activity.description.length > 40 
              ? `${activity.description.substring(0, 40)}...` 
              : activity.description}
          </p>
          <p className="text-xs text-gray-600">
            Nº {activity.activityNumber} • {formatDate(activity.activityDate)}
          </p>
        </div>

        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            {activity.authors && activity.authors.length > 0 && (
              <div className="flex items-center space-x-1">
                <Users2 className="h-3 w-3 text-gray-500" />
                <span className="text-xs text-gray-600">
                  {activity.authors.length === 1 
                    ? activity.authors[0].name 
                    : `${activity.authors[0].name} +${activity.authors.length - 1}`}
                </span>
              </div>
            )}
          </div>
          <Badge variant="outline" className="text-xs">
            {activity.situacao}
          </Badge>
        </div>
      </Card>
    </Link>
  );

  if (isLoading) {
    return (
      <div className="space-y-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="animate-pulse">
            <div className="h-24 bg-gray-200 rounded-lg"></div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
      {/* Indicações */}
      <div className="space-y-4">
        <div className="flex items-center space-x-2 mb-4">
          <div className="w-8 h-8 rounded-lg bg-blue-100 flex items-center justify-center">
            <FileText className="h-4 w-4 text-blue-600" />
          </div>
          <h3 className="text-lg font-semibold text-gray-800">Últimas Indicações</h3>
        </div>
        <div className="space-y-3">
          {activitiesByType?.indicacoes?.length > 0 ? (
            activitiesByType.indicacoes.map((activity: any) => 
              renderActivityCard(activity, 'Indicação')
            )
          ) : (
            <Card className="p-4 text-center text-gray-500 text-sm">
              Nenhuma indicação encontrada
            </Card>
          )}
        </div>
      </div>

      {/* Projetos de Lei */}
      <div className="space-y-4">
        <div className="flex items-center space-x-2 mb-4">
          <div className="w-8 h-8 rounded-lg bg-green-100 flex items-center justify-center">
            <Gavel className="h-4 w-4 text-green-600" />
          </div>
          <h3 className="text-lg font-semibold text-gray-800">Últimos Projetos de Lei</h3>
        </div>
        <div className="space-y-3">
          {activitiesByType?.projetosLei?.length > 0 ? (
            activitiesByType.projetosLei.map((activity: any) => 
              renderActivityCard(activity, 'Projeto de Lei')
            )
          ) : (
            <Card className="p-4 text-center text-gray-500 text-sm">
              Nenhum projeto de lei encontrado
            </Card>
          )}
        </div>
      </div>

      {/* Moções */}
      <div className="space-y-4">
        <div className="flex items-center space-x-2 mb-4">
          <div className="w-8 h-8 rounded-lg bg-purple-100 flex items-center justify-center">
            <FileBarChart className="h-4 w-4 text-purple-600" />
          </div>
          <h3 className="text-lg font-semibold text-gray-800">Últimas Moções</h3>
        </div>
        <div className="space-y-3">
          {activitiesByType?.mocoes?.length > 0 ? (
            activitiesByType.mocoes.map((activity: any) => 
              renderActivityCard(activity, 'Moção')
            )
          ) : (
            <Card className="p-4 text-center text-gray-500 text-sm">
              Nenhuma moção encontrada
            </Card>
          )}
        </div>
      </div>
    </div>
  );
};

// Componente para exibir as últimas atividades legislativas
const LegislativeActivitiesWidget = () => {
  const { data: activities, isLoading } = useQuery({
    queryKey: ['/api/public/legislative-activities', { limit: 3 }],
    queryFn: async () => {
      const response = await fetch('/api/public/legislative-activities?limit=3&page=1');
      if (!response.ok) {
        throw new Error('Erro ao buscar atividades');
      }
      return response.json();
    },
    select: (data: any) => {
      const rawActivities = data?.activities || [];
      return rawActivities.slice(0, 3); // Garantir apenas 3 atividades mais recentes
    },
    refetchInterval: 30000, // Refetch a cada 30 segundos
    staleTime: 0, // Dados considerados obsoletos imediatamente
    refetchOnWindowFocus: true, // Refetch quando a janela ganhar foco
    refetchIntervalInBackground: true // Continua refetch em background
  });

  const formatDate = (dateString: string) => {
    try {
      return format(new Date(dateString), 'dd/MM/yyyy', { locale: ptBR });
    } catch {
      return dateString;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Tramitação Finalizada':
        return 'bg-green-100 text-green-800';
      case 'Arquivado':
        return 'bg-gray-100 text-gray-800';
      case 'Aguardando Análise':
        return 'bg-blue-100 text-blue-800';
      case 'Análise de Parecer':
        return 'bg-yellow-100 text-yellow-800';
      case 'Aguardando Deliberação':
        return 'bg-orange-100 text-orange-800';
      case 'Aguardando Despacho do Presidente':
        return 'bg-purple-100 text-purple-800';
      case 'Aguardando Envio ao Executivo':
        return 'bg-indigo-100 text-indigo-800';
      case 'Devolvida ao Autor':
        return 'bg-red-100 text-red-800';
      case 'Pronta para Pauta':
        return 'bg-cyan-100 text-cyan-800';
      case 'Tramitando em Conjunto':
        return 'bg-teal-100 text-teal-800';
      case 'Vetado':
        return 'bg-red-100 text-red-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const getStatusText = (status: string) => {
    return status || 'Status não informado';
  };

  if (isLoading) {
    return (
      <div className="flex justify-center py-10">
        <Loader2 className="h-10 w-10 animate-spin" style={{color: '#48654e'}} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {activities?.map((activity: any) => (
        <Link key={activity.id} href={`/public/atividades/${activity.id}`}>
          <Card className="hover:shadow-md transition-shadow duration-200 cursor-pointer border-l-8 border-l-green-700">
            <CardContent className="p-4">
              <div className="space-y-3">
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <h4 className="font-semibold text-sm leading-tight" style={{color: '#48654e'}}>
                      {activity.title}
                    </h4>
                    <p className="text-xs text-gray-600 mt-1">
                      {activity.type || 'Atividade Legislativa'}
                    </p>
                  </div>
                  <Badge className={`text-xs ${getStatusColor(activity.status)}`}>
                    {getStatusText(activity.status)}
                  </Badge>
                </div>

                {activity.description && (
                  <p className="text-xs text-gray-700 line-clamp-2">
                    {activity.description.substring(0, 100)}...
                  </p>
                )}

                <div className="flex items-center justify-between text-xs text-gray-500 ">
                  <div className="flex items-center">
                    <Clock size={12} className="mr-1" />
                    {formatDate(activity.sessionDate || activity.date || activity.createdAt)}
                  </div>
                  <div className="flex items-center">
                    <Eye size={12} className="mr-1" />
                    Ver detalhes
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </Link>
      ))}

      {(!activities || activities.length === 0) && (
        <div className="text-center py-8 text-gray-500">
          <FileText size={32} className="mx-auto mb-2 opacity-50" />
          <p className="text-sm">Nenhuma atividade encontrada</p>
        </div>
      )}

      <div className="text-center mt-6">
        <Link href="/public/atividades">
          <Button variant="outline" size="sm" className="text-sm">
            <FileText className="mr-2" size={16} />
            Ver Todas as Atividades
          </Button>
        </Link>
      </div>
    </div>
  );
};

// Interface para QuickServiceCard
interface QuickServiceCardProps {
  title: string;
  description: string;
  icon: React.ElementType;
  href: string;
  external?: boolean;
}

const QuickServiceCard = ({ title, description, icon: Icon, href, external = false }: QuickServiceCardProps) => {
  const handleClick = () => {
    if (external) {
      window.open(href, '_blank', 'noopener,noreferrer');
    }
  };

  if (external) {
    return (
      <Card className="group cursor-pointer transition-all duration-300 hover:shadow-lg hover:scale-95 border-0 bg-white/80 backdrop-blur-sm" onClick={handleClick}>
        <CardContent className="p-6">
          <div className="flex items-start space-x-4">
            <div className="p-3 rounded-lg transition-colors bg-indigo-900">
              <Icon size={24} style={{color: '#e4e6da'}} />
            </div>
            <div className="flex-1">
              <h3 className="font-semibold text-lg mb-2 group-hover:text-blue-600 transition-colors" style={{color: '#253529'}}>
                {title}
              </h3>
              <p className="text-gray-600 text-sm leading-relaxed">
                {description}
              </p>
            </div>
            <ChevronRight size={20} className="text-gray-400 group-hover:text-green-600 transition-colors" />
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Link href={href}>
      <Card className="group cursor-pointer transition-all duration-300 hover:shadow-lg hover:scale-95 border-0 bg-white/80 backdrop-blur-sm">
        <CardContent className="p-6">
          <div className="flex items-start space-x-4">
            <div className="p-3 rounded-lg transition-colors bg-indigo-900">
              <Icon size={24} style={{color: '#e4e6da'}} />
            </div>
            <div className="flex-1">
              <h3 className="font-semibold text-lg mb-2 group-hover:text-blue-600 transition-colors" style={{color: '#253529'}}>
                {title}
              </h3>
              <p className="text-gray-600 text-sm leading-relaxed">
                {description}
              </p>
            </div>
            <ChevronRight size={20} className="text-gray-400 group-hover:text-green-600 transition-colors" />
          </div>
        </CardContent>
      </Card>
    </Link>
  );
};

// Interface para NewsCard
interface NewsCardProps {
  id: number;
  title: string;
  excerpt: string;
  date: string;
  imageUrl?: string;
  category: string;
}

const NewsCard = ({ id, title, excerpt, date, imageUrl, category }: NewsCardProps) => (
  <Link href={`/noticias/${id}`}>
    <Card className="group cursor-pointer h-full hover:shadow-lg transition-all duration-300">
      <div className="relative">
        {imageUrl && (
          <div className="aspect-[16/9] overflow-hidden rounded-t-lg">
            <img 
              src={imageUrl} 
              alt={title}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            />
          </div>
        )}
        <Badge className="absolute top-3 left-3 text-xs" style={{backgroundColor: '#253529', color: 'white'}}>
          {category}
        </Badge>
      </div>
      <CardContent className="p-4">
        <h3 className="font-semibold text-lg mb-2 line-clamp-2 group-hover:text-blue-600 transition-colors">
          {title}
        </h3>
        <p className="text-gray-600 text-sm line-clamp-3 mb-3">
          {excerpt}
        </p>
        <div className="flex justify-between items-center">
          <span className="text-xs text-gray-500">{date}</span>
          <ArrowRight size={16} className="text-gray-400 group-hover:text-blue-600 transition-colors" />
        </div>
      </CardContent>
    </Card>
  </Link>
);

// Interface para CouncilorCard
interface CouncilorCardProps {
  id: string;
  name: string;
  role?: string;
  party?: string;
  imageUrl?: string;
  profileImageUrl?: string;
  occupation?: string;
  education?: string;
}

const CouncilorCard = ({ id, name, role, party, imageUrl, profileImageUrl, occupation, education, slug }: CouncilorCardProps & { slug?: string }) => (
  <Link href={`/public/vereadores/${slug || id}`}>
    <Card className="group cursor-pointer transition-all duration-300 hover:shadow-lg">
      <CardHeader className="pb-2 pt-6">
        <div className="flex justify-center mb-4">
          <Avatar className="h-24 w-24 border-4 border-white shadow-md">
            <AvatarImage src={profileImageUrl || imageUrl} />
            <AvatarFallback className="text-white text-lg" style={{backgroundColor: '#7FA653'}}>{getInitials(name)}</AvatarFallback>
          </Avatar>
        </div>
        <CardTitle className="text-lg">{name}</CardTitle>
        <CardDescription>{party || occupation || "Vereador(a)"}</CardDescription>
      </CardHeader>
      <CardContent className="pt-0">
        {role && (
          <Badge variant="secondary" className="mb-2">
            {role}
          </Badge>
        )}
        {education && (
          <p className="text-sm text-gray-600 line-clamp-2">
            {education}
          </p>
        )}
      </CardContent>
    </Card>
  </Link>
);

// Interface para EventCard
interface EventCardProps {
  id: number;
  title: string;
  date: string;
  time: string;
  location: string;
  type: string;
}

const EventCard = ({ id, title, date, time, location, type }: EventCardProps) => (
  <Link href={`/public/eventos/${id}`}>
    <Card className="group cursor-pointer transition-all duration-300 hover:shadow-lg border-l-4" style={{borderLeftColor: '#7FA653'}}>
      <CardContent className="p-4">
        <div className="flex items-start justify-between mb-2">
          <Badge variant="outline" className={`text-xs ${getEventTypeColor(type)}`}>
            <div className={`w-2 h-2 rounded-full mr-1 ${getEventTypeDot(type)}`}></div>
            {type}
          </Badge>
          <span className="text-xs text-gray-500">{time}</span>
        </div>
        <h3 className="font-semibold text-sm mb-2 line-clamp-2 group-hover:text-blue-600 transition-colors">
          {title}
        </h3>
        <div className="space-y-1 text-xs text-gray-600">
          <div className="flex items-center">
            <Calendar size={12} className="mr-1" />
            {date}
          </div>
          <div className="flex items-center">
            <Building size={12} className="mr-1" />
            {location}
          </div>
        </div>
      </CardContent>
    </Card>
  </Link>
);

// Dados mockados para serviços rápidos
const quickServices = [
  {
    title: "Transparência",    
    icon: PieChart,
    href: "https://srv.sjduaspontes.sp.gov.br/transparenciaCAMARA/",
    external: true
  },
  {
    title: "Atividades",    
    icon: Gavel,
    href: "/public/atividades"
  },
  {
    title: "Sessões",    
    icon: Zap,
    href: "/public/sessoes"
  },
  {
    title: "Documentos",    
    icon: FileText,
    href: "/public/documentos"
  },
  {
    title: "Estrutura Organizacional",    
    icon: Gavel,
    href: "#",
      external: true,
  },
  {
    title: "Licitações",    
    icon: FileSearch,
    href: "https://srv.sjduaspontes.sp.gov.br/transparenciaCAMARA/?AcessoIndividual=lnkLicitacoes",
    external: true,
  },
  {
    title: "Recursos Humanos",    
    icon: PieChart,
    href: "#",
      external: true,
  },
  {
    title: "Controle Interno",    
    icon: Building,
    href: "/documentos?tipo=Controle%20Interno"
  }
];
// Dados dos serviços por categoria
const servicesData = {

  acessoRapido: [
    { title: "Portal da Transparência", icon: Eye, color: "bg-green-600" },
    { title: "Nota Fiscal Eletrônica", icon: FileCheck, color: "bg-blue-600", url: "https://espinosa.sintesenotafiscal.com.br/NFSEWeb/"  },
    { title: "Ouvidoria Municipal", icon: Users, color: "bg-orange-600" },
    { title: "E-SIC - Informações", icon: Shield, color: "bg-purple-600" },
    { title: "Licitações e Contratos", icon: FileBarChart, color: "bg-red-600" },
    { title: "Portal do Cidadão", icon: UserCheck, color: "bg-teal-600" },
    { title: "Agenda de Eventos", icon: Calendar, color: "bg-indigo-600" },
    { title: "Notícias Municipais", icon: Newspaper, color: "bg-yellow-600" }
  ],
  servidor: [
    { title: "Portal do Servidor", icon: UserCheck, color: "bg-blue-700" },
    { title: "Contracheque Online", icon: DollarSign, color: "bg-green-700" },
    { title: "Férias e Licenças", icon: Time, color: "bg-orange-700" },
    { title: "Benefícios", icon: Heart, color: "bg-red-700" },
    { title: "Treinamentos", icon: GraduationCap, color: "bg-purple-700" },
    { title: "Avaliação de Desempenho", icon: TrendingUp, color: "bg-teal-700" },
    { title: "Protocolo Interno", icon: FileText, color: "bg-indigo-700" },
    { title: "Suporte Técnico", icon: Building2, color: "bg-gray-700" }
  ],
  empresas: [
    { title: "Alvará de Funcionamento", icon: Building2, color: "bg-blue-800" },
    { title: "CNPJ - Consulta", icon: FileSearch, color: "bg-green-800" },
    { title: "Tributos Empresariais", icon: Payment, color: "bg-orange-800" },
    { title: "Licenciamento Ambiental", icon: Globe, color: "bg-teal-800" },
    { title: "Nota Fiscal Eletrônica", icon: FileBarChart, color: "bg-purple-800" },
    { title: "Cadastro de Fornecedores", icon: Building, color: "bg-red-800" },
    { title: "Parcelamento de Débitos", icon: DollarSign, color: "bg-yellow-800" },
    { title: "Certidões Negativas", icon: Shield, color: "bg-indigo-800" }
  ]
};

export default function HomePage() {
  const [activeServiceTab, setActiveServiceTab] = useState('acessoRapido');

  // Consulta real à API para obter dados de eventos
  const { data: events = [], isLoading: eventsLoading } = useQuery({
    queryKey: ['/api/public/events'],
    refetchInterval: 30000 // Atualizar a cada 30 segundos
  });

  const { data: councilors = [], isLoading: councilorLoading } = useQuery({
    queryKey: ['/api/public/councilors'],
    enabled: true,
    refetchInterval: 30000, // Refetch a cada 30 segundos
    staleTime: 0, // Dados considerados obsoletos imediatamente
    refetchOnWindowFocus: true, // Refetch quando a janela ganhar foco
    refetchIntervalInBackground: true // Continua refetch em background
  });

  const { data: newsResponse, isLoading: newsLoading } = useQuery({
    queryKey: ['/api/public/news'],
    enabled: true,
    refetchInterval: 30000, // Refetch a cada 30 segundos
    staleTime: 0, // Dados considerados obsoletos imediatamente
    refetchOnWindowFocus: true, // Refetch quando a janela ganhar foco
    refetchIntervalInBackground: true // Continua refetch em background
  });

  const news = (newsResponse as any)?.articles || [];



  // Formatador de datas
  const formatDate = (dateString: string) => {
    try {
      const date = new Date(dateString);
      return format(date, "dd 'de' MMMM 'de' yyyy", { locale: ptBR });
    } catch (error) {
      return dateString; // Se já for uma string formatada, retorna como está
    }
  };

  return (
    <>
      <Helmet>
        <title>Câmara Municipal de Espinosa/MG</title>
        <meta name="description" content="Portal público do Sistema Legislativo Municipal de Espinosa/MG. Acesse informações sobre vereadores, documentos, atividades legislativas e mais." />
      </Helmet>

      {/* Seção Hero Principal com vista aérea */}
      <section className="relative min-h-[50vh] flex items-center justify-center overflow-hidden">
        {/* Vídeo de fundo */}
        <div className="absolute inset-0 w-full h-full z-0">
          <div className="w-full h-full flex items-center justify-center">
            <iframe
              className="pointer-events-none"
              style={{
                width: '100vw',
                height: '56.25vw', // 16:9 aspect ratio (9/16 = 0.5625)
                minHeight: '100vh',
                minWidth: '177.78vh', // 16:9 aspect ratio (16/9 = 1.7778)
                objectFit: 'cover'
              }}
              src="https://www.youtube.com/embed/EKR4kbljKco?start=15&autoplay=1&mute=1&loop=1&controls=0&showinfo=0&rel=0&iv_load_policy=3&modestbranding=1&playlist=EKR4kbljKco"
              title="Vídeo de fundo da Câmara Municipal"
              frameBorder="0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        </div>

        {/* Overlay escuro para melhorar legibilidade do texto */}
        <div className="absolute inset-0 bg-black bg-opacity-60 z-10"></div>

        <div className="max-w-7xl mx-auto px-4 relative z-10">
          <div className="text-center text-white">
            <p className="text-xl md:text-2xl mb-8 opacity-90 max-w-3xl mx-auto">
              Transparência, participação e democracia ao alcance de todos.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link href="/public/vereadores">
                <Button size="lg" className="bg-blue-950 text-white hover:bg-blue-900">
                  <Users className="mr-2" />
                  Conheça os Vereadores
                </Button>
              </Link>
              <Link href="/documentos">
                  <Button size="lg" variant="outline" className="border-white text-blue-900 hover:bg-white hover:text-blue-700">
                  <FileText className="mr-2" />
                  Documentos Públicos
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Seção de Serviços Rápidos */}
      <section className="py-4 px-2 bg-white">
        <div className="max-w-7xl mx-auto px-4">     
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {quickServices.slice(0, 8).map((service, index) => (
              <QuickServiceCard
                key={index}
                title={service.title}
                description={service.description}
                icon={service.icon}
                href={service.href}
                external={service.external}
              />
            ))}
          </div>
        </div>
      </section>
      {/* Nova Seção: Redes Sociais e Banners */}
      <section className="py-12 px-4 bg-gradient-to-br from-blue-50 to-indigo-100">
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">

            {/* Coluna Esquerda - Redes Sociais (1/3 do espaço) */}
            <div className="lg:col-span-1 space-y-2">              

              {/* Instagram */}
              <div 
                className="bg-white rounded-lg shadow-sm p-4 hover:shadow-md transition-all duration-300 cursor-pointer group"
                onClick={() => window.open('https://www.instagram.com/camaramunicipaldeespinosa/', '_blank')}
              >
                <div className="flex items-center space-x-3">
                  <div className="w-12 h-12 bg-gradient-to-br from-pink-500 to-orange-400 rounded-xl flex items-center justify-center group-hover:scale-105 transition-transform duration-300">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="white">
                      <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.40s-.644-1.44-1.439-1.44z"/>
                    </svg>
                  </div>
                  <div className="flex-1">
                    <h3 className="text-lg font-bold text-gray-800 group-hover:text-pink-600 transition-colors">
                      Instagram
                    </h3>
                    <p className="text-gray-600 text-xs mb-1">
                      Siga nossa página
                    </p>                    
                  </div>
                  <div className="w-6 h-6 bg-pink-100 rounded-full flex items-center justify-center group-hover:bg-pink-200 transition-colors">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" className="text-pink-600">
                      <path d="m9 18 6-6-6-6"/>
                    </svg>
                  </div>
                </div>
              </div>

              {/* Facebook */}
              <div 
                className="bg-white rounded-lg shadow-sm p-4 hover:shadow-md transition-all duration-300 cursor-pointer group"
                onClick={() => window.open('https://www.facebook.com/camarasaojoaodasduaspontes', '_blank')}
              >
                <div className="flex items-center space-x-3">
                  <div className="w-12 h-12 bg-blue-600 rounded-xl flex items-center justify-center group-hover:scale-105 transition-transform duration-300">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="white">
                      <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
                    </svg>
                  </div>
                  <div className="flex-1">
                    <h3 className="text-lg font-bold text-gray-800 group-hover:text-blue-600 transition-colors">
                      Facebook
                    </h3>
                    <p className="text-gray-600 text-xs mb-1">
                      Curta nossa página
                    </p>                    
                  </div>
                  <div className="w-6 h-6 bg-blue-100 rounded-full flex items-center justify-center group-hover:bg-blue-200 transition-colors">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" className="text-blue-600">
                      <path d="m9 18 6-6-6-6"/>
                    </svg>
                  </div>
                </div>
              </div>

              {/* eOuve */}
              <div 
                className="bg-white rounded-lg shadow-sm p-4 hover:shadow-md transition-all duration-300 cursor-pointer group"
                onClick={() => window.open('https://www.youtube.com/@camaramunicipaldeespinosa', '_blank')}
              >
                <div className="flex items-center space-x-3">
                  <div className="w-12 h-12 bg-yellow-500 rounded-xl flex items-center justify-center group-hover:scale-105 transition-transform duration-300">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="white" stroke="currentColor" strokeWidth="2">
                      <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/>
                      <path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
                      <line x1="12" x2="12" y1="19" y2="22"/>
                      <line x1="8" x2="16" y1="22" y2="22"/>
                    </svg>
                  </div>
                  <div className="flex-1">
                    <h3 className="text-lg font-bold text-gray-800 group-hover:text-yellow-600 transition-colors">
                      Youtube
                    </h3>
                    <p className="text-gray-600 text-xs mb-1">
                      Sessões ao vivo
                    </p>                    
                  </div>
                  <div className="w-6 h-6 bg-yellow-100 rounded-full flex items-center justify-center group-hover:bg-yellow-200 transition-colors">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" className="text-yellow-600">
                      <path d="m9 18 6-6-6-6"/>
                    </svg>
                  </div>
                </div>
              </div>
            </div>

            {/* Coluna Direita - Slider de Banners (2/3 do espaço) */}
            <div className="lg:col-span-2 space-y-6">              

              {/* Carousel de Banners */}
              <Carousel
                opts={{ 
                  loop: true
                }}
                className="w-full"
              >
                <CarouselContent>
                  <CarouselItem>
                    <div className="relative bg-gradient-to-r from-red-600 via-pink-600 to-purple-700 rounded-2xl overflow-hidden shadow-xl">
                      <div className="absolute inset-0 bg-gradient-to-br from-transparent to-black/30"></div>
                      <div className="relative p-8 flex items-center justify-between min-h-[280px]">
                        <div className="flex-1 text-white z-10">
                          <div className="inline-block bg-red-500 text-white px-3 py-1 rounded-full text-sm font-bold mb-4 animate-pulse">
                            🔴 AO VIVO
                          </div>
                          <h3 className="text-3xl font-bold mb-3 leading-tight">
                            ACOMPANHE AS<br/>
                            SESSÕES DA CÂMARA
                          </h3>
                          <p className="text-pink-100 mb-4 text-lg">
                            Transmissões ao vivo no YouTube
                          </p>
                          <Button 
                            className="bg-white text-red-700 hover:bg-red-50 font-bold px-6 py-3 rounded-lg transition-all duration-300 hover:scale-105"
                            onClick={() => window.open('https://www.youtube.com/@camaramunicipaldeespinosa', '_blank')}
                          >
                            Assistir Agora 📺
                          </Button>
                        </div>
                        <div className="flex-1 flex justify-end items-center">
                          <div className="w-48 h-48 relative">
                            <div className="absolute inset-0 bg-white/10 rounded-full animate-pulse"></div>
                            <div className="absolute inset-4 bg-white/20 rounded-full flex items-center justify-center">
                              <Youtube className="text-white" size={64} />
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </CarouselItem>

                  {/* Banner 2 - Transparência */}
                  <CarouselItem>
                    <div className="relative bg-gradient-to-r from-blue-600 via-indigo-700 to-purple-800 rounded-2xl overflow-hidden shadow-xl">
                      <div className="absolute inset-0 bg-gradient-to-br from-transparent to-black/30"></div>
                      <div className="relative p-8 flex items-center justify-between min-h-[280px]">
                        <div className="flex-1 text-white z-10">
                          <div className="inline-block bg-green-600 text-white px-3 py-1 rounded-full text-sm font-bold mb-4">
                            👁️ TRANSPARÊNCIA TOTAL
                          </div>
                          <h3 className="text-3xl font-bold mb-3 leading-tight">
                            PORTAL DA<br/>
                            TRANSPARÊNCIA
                          </h3>
                          <p className="text-blue-100 mb-4 text-lg">
                            Acesse todas as informações públicas
                          </p>
                          <Link href="https://cmespinosa.cidadesmg.com.br/portaltransparencia/index.xhtml">
                            <Button 
                              className="bg-white text-blue-700 hover:bg-blue-50 font-bold px-6 py-3 rounded-lg transition-all duration-300 hover:scale-105"
                            >
                              Acessar Portal 📊
                            </Button>
                          </Link>
                        </div>
                        <div className="flex-1 flex justify-end items-center">
                          <div className="w-48 h-48 relative">
                            <div className="absolute inset-0 bg-white/10 rounded-full animate-pulse"></div>
                            <div className="absolute inset-4 bg-white/20 rounded-full flex items-center justify-center">
                              <Eye className="text-white" size={64} />
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </CarouselItem>

                  {/* Banner 3 - Sessões ao Vivo */}
                  
                </CarouselContent>

                {/* Controles do Carousel */}
                <CarouselPrevious className="left-4 bg-white/90 hover:bg-white text-gray-700" />
                <CarouselNext className="right-4 bg-white/90 hover:bg-white text-gray-700" />

                {/* Indicadores de pontos */}
                <div className="flex justify-center space-x-2 mt-6">
                  <div className="w-2 h-2 bg-white/60 rounded-full"></div>
                  <div className="w-2 h-2 bg-white/60 rounded-full"></div>
                  <div className="w-2 h-2 bg-white/60 rounded-full"></div>
                </div>
              </Carousel>
            </div>
          </div>
        </div>
      </section>
      {/* Seção: Atividades Legislativas por Tipo */}
      <section className="py-16 bg-gray-50">
        <div className="max-w-7xl mx-auto px-4">
          <div className="text-center mb-12">
            <div className="flex items-center justify-center mb-6">
              <div className="flex items-center space-x-3">
                <div className="w-12 h-12 rounded-lg flex items-center justify-center" style={{backgroundColor: '#0c4a6e'}}>
                  <Gavel className="h-6 w-6 text-white" />
                </div>
                <h2 className="text-3xl md:text-2xl font-bold" style={{color: '#2d3748'}}>
                  Atividades Legislativas Recentes
                </h2>
              </div>
            </div>
            <p className="text-base text-gray-600 max-w-3xl mx-auto">
              Acompanhe em tempo real as últimas indicações, projetos de lei e moções da Câmara Municipal
            </p>
          </div>

          <LatestActivitiesByType />

          <div className="text-center mt-12">
            <Link href="/atividades">
              <Button size="lg" className="text-white hover:opacity-90 transition-all duration-300"
                      style={{backgroundColor: '#0c4a6e'}}>
                <FileSearch className="mr-3" size={20} />
                Ver Todas as Atividades
                <ArrowRight className="ml-2" size={16} />
              </Button>
            </Link>
          </div>
        </div>
      </section>

    

      {/* Seção de notícias com layout de duas colunas */}
      <section className="py-10 px-4 bg-gray-50">
        <div className="max-w-7xl mx-auto px-4">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6">
            <h2 className="text-2xl font-bold flex items-center">
              <FileText className="mr-2" style={{color: '#134a9a'}} />
              Notícias e Publicações
            </h2>
            <Link href="/noticias">
              <span className="hover:underline mt-2 sm:mt-0 flex items-center cursor-pointer" style={{color: '#48654e'}}>
                Ver todas <ChevronRight size={16} />
              </span>
            </Link>
          </div>

          {/* Seção de notícias do banco de dados - Layout responsivo 3 colunas */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Coluna principal (maior) - ocupa mais espaço */}
            <div className="lg:col-span-6">
              <div className="bg-white dark:bg-gray-800 rounded-xl shadow-md overflow-hidden">
                <div className="p-6">                
                  {newsLoading ? (
                    <div className="flex justify-center items-center py-16">
                      <Loader2 className="h-8 w-8 animate-spin" style={{color: '#48654e'}} />
                    </div>
                  ) : news.length > 0 ? (
                    <>
                      {/* Destaque principal com carrossel */}
                      <Carousel
                        opts={{ 
                          loop: true
                        }}
                        className="w-full mb-8"
                      >
                        <CarouselContent>
                          {news.slice(0, 2).map((item: any) => (
                            <CarouselItem key={item.id}>
                              <div className="relative aspect-[16/9] w-full overflow-hidden rounded-xl">
                                <img
                                  src={item.coverImage || item.imageUrl || '/api/placeholder/400/300'} 
                                  alt={item.title}
                                  className="h-full w-full object-cover"
                                />
                                <div className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent flex flex-col justify-end p-6">
                                  <Badge className="self-start mb-3 text-xs" style={{backgroundColor: '#48654e'}}>
                                    {item.category?.name || item.category || 'Notícia'}
                                  </Badge>
                                  <h3 className="text-white text-xl font-bold mb-2 line-clamp-2">
                                    {item.title}
                                  </h3>
                                  <p className="text-gray-200 text-sm line-clamp-2 mb-3">
                                    {item.excerpt || item.content?.slice(0, 150) + '...'}
                                  </p>
                                  <div className="flex justify-between items-center">
                                    <span className="text-gray-300 text-xs">{formatDate(item.createdAt || item.date)}</span>
                                    <Link href={`/noticias/${item.id}`}>
                                      <Button size="sm" variant="secondary" className="text-xs">
                                        Ler mais
                                      </Button>
                                    </Link>
                                  </div>
                                </div>
                              </div>
                            </CarouselItem>
                          ))}
                        </CarouselContent>
                        <CarouselPrevious />
                        <CarouselNext />
                      </Carousel>

                      {/* Grid de notícias menores */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                        {news.slice(0, 2).map((item: any) => (
                          <NewsCard
                            key={item.id}
                            id={item.id}
                            title={item.title}
                            excerpt={item.excerpt || item.content?.slice(0, 100) + '...'}
                            date={formatDate(item.createdAt || item.date)}
                            imageUrl={item.coverImage || item.imageUrl}
                            category={item.category?.name || item.category || 'Notícia'}
                          />
                        ))}
                      </div>
                    </>
                  ) : (
                    <div className="text-center py-16 text-gray-500">
                      <Newspaper className="mx-auto mb-4 h-12 w-12 text-gray-300" />
                      <p className="text-lg">Nenhuma notícia encontrada</p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Segunda coluna - Últimos eventos */}
            <div className="lg:col-span-3">
              <div className="bg-white rounded-lg shadow-md p-4 h-full">
                <h3 className="text-lg font-semibold mb-4 border-b pb-2 flex items-center " style={{color: '#134a9a'}}>
                  <Calendar className="mr-2" style={{color: '#134a9a'}} size={20} />
                  Últimos Eventos
                </h3>

                {eventsLoading ? (
                  <div className="flex justify-center items-center py-8">
                    <Loader2 className="h-8 w-8 animate-spin" style={{color: '#134a9a'}} />
                  </div>
                ) : (events as any[]).length > 0 ? (
                  <div className="space-y-4">
                    {events.slice(0, 4).map((event: any) => (
                      <EventCard
                        key={event.id}
                        id={event.id}
                        title={event.title}
                        date={event.date}
                        time={event.time}
                        location={event.location}
                        type={event.type}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8 text-gray-500">
                    <Calendar className="mx-auto mb-2 h-12 w-12 text-gray-300" />
                    <p className="text-sm">Nenhum evento próximo</p>
                  </div>
                )}

                {(events as any[]).length > 0 && (
                  <Link href="/public/sessoes">
                    <Button variant="ghost" size="sm" className="w-full mt-4 hover:opacity-80" style={{color: '#134a9a'}}>
                      Ver agenda completa
                      <ArrowRight className="ml-2 h-4 w-4" />
                    </Button>
                  </Link>
                )}
              </div>
            </div>

            {/* Terceira coluna - Clima e outros widgets */}
            <div className="lg:col-span-3">
              <div className="space-y-6">
                {/* Widget do clima com dados reais */}
                <WeatherWidget variant="detailed" className="bg-sky-100 shadow-md" />

                {/* Widget de Dados Demográficos - Espinosa/MG */}
                <div className="bg-white rounded-lg shadow-md p-4">
                  <h3 className="text-lg font-semibold mb-4 border-b pb-2 flex items-center " style={{color: '#134a9a'}}>
                    <Building className="mr-2" style={{color: '#134a9a'}} size={20} />
                    Espinosa em Números
                  </h3>

                  <div className="grid grid-cols-1 gap-3">
                    {/* População */}
                    <div className="flex items-center space-x-3 p-2 bg-blue-50 rounded-lg">
                      <div className="w-8 h-8 bg-blue-100 rounded-full flex items-center justify-center">
                        <Users2 size={16} className="text-blue-600" />
                      </div>
                      <div>
                        <p className="text-xs text-gray-600">População</p>
                        <p className="text-sm font-medium text-blue-700">31.375</p>
                      </div>
                    </div>

                    {/* Área */}
                    <div className="flex items-center space-x-3 p-2 bg-green-50 rounded-lg">
                      <div className="w-8 h-8 bg-green-100 rounded-full flex items-center justify-center">
                        <MapPin size={16} className="text-green-600" />
                      </div>
                      <div>
                        <p className="text-xs text-gray-600">Área</p>
                        <p className="text-sm font-medium text-green-700">1.868,97 km²</p>
                      </div>
                    </div>

                    {/* Densidade Demográfica */}
                    <div className="flex items-center space-x-3 p-2 bg-purple-50 rounded-lg">
                      <div className="w-8 h-8 bg-purple-100 rounded-full flex items-center justify-center">
                        <Building2 size={16} className="text-purple-600" />
                      </div>
                      <div>
                        <p className="text-xs text-gray-600">Densidade Demográfica</p>
                        <p className="text-sm font-medium text-purple-700">16,29 hab/km²</p>
                      </div>
                    </div>

                    {/* PIB per capita */}
                    <div className="flex items-center space-x-3 p-2 bg-yellow-50 rounded-lg">
                      <div className="w-8 h-8 bg-yellow-100 rounded-full flex items-center justify-center">
                        <DollarSign size={16} className="text-yellow-600" />
                      </div>
                      <div>
                        <p className="text-xs text-gray-600">PIB per capita</p>
                        <p className="text-sm font-medium text-yellow-700">R$ 11.517</p>
                      </div>
                    </div>

                    {/* IDHM */}
                    <div className="flex items-center space-x-3 p-2 bg-teal-50 rounded-lg">
                      <div className="w-8 h-8 bg-teal-100 rounded-full flex items-center justify-center">
                        <TrendingUp size={16} className="text-teal-600" />
                      </div>
                      <div>
                        <p className="text-xs text-gray-600">IDHM</p>
                        <p className="text-sm font-medium text-teal-700">0,627</p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 pt-2 border-t border-gray-200">
                    <p className="text-xs text-gray-500 text-center">
                      Fonte: IBGE - Dados oficiais 2024/2025
                    </p>
                  </div>
                </div>

                {/* Mini Banner Instagram */}
                <div className="bg-gradient-to-r from-purple-500 via-pink-500 to-orange-400 rounded-lg shadow-md overflow-hidden cursor-pointer hover:shadow-lg transition-shadow duration-300"
                     style={{height: '70px', width: '100%', maxWidth: '286px', margin: '20px auto 0 auto'}}
                     onClick={() => window.open('https://www.instagram.com/camaramunicipaldeespinosa/', '_blank')}>
                  <div className="h-full flex items-center justify-between px-4 text-white">
                    <div className="flex items-center space-x-3">
                      <div className="w-10 h-10 bg-white/20 rounded-full flex items-center justify-center backdrop-blur-sm">
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" className="text-white">
                          <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/>
                        </svg>
                      </div>
                      <div>
                        <div className="font-bold text-sm">@camaramunicipaldeespinosa</div>
                        <div className="text-xs opacity-90">Siga no Instagram</div>
                      </div>
                    </div>
                    <div className="text-right">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" className="text-white/80">
                        <path d="m12 4-1.41 1.41L16.17 11H4v2h12.17l-5.58 5.59L12 20l8-8z"/>
                      </svg>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Seção de Vereadores com Métricas Interativas */}
      <CouncilorMetricsSection />

      {/* Seção de Vídeos da Câmara Municipal */}
      <section className="py-16 bg-gray-50">
        <div className="max-w-7xl mx-auto px-4">
          <div className="text-center mb-12">
            <h2 className="text-3xl md:text-4xl font-bold mb-4" style={{color: '#134a9a'}}>
              Vídeos da Câmara Municipal
            </h2>
            <p className="text-lg text-gray-600 max-w-2xl mx-auto">
              Acompanhe as sessões, eventos e atividades da Câmara Municipal de Espinosa/MG
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
            {/* Vídeos do YouTube - 3 colunas */}
            <div className="lg:col-span-3">
              <YouTubeVideosWidget />
            </div>

            {/* Widget Meteorológico - 1 coluna */}
            <div className="lg:col-span-1">
              <WeatherWidget variant="detailed" className="h-full" />
            </div>
          </div>

          {/* Link para o canal completo */}
          <div className="text-center">
            <a 
              href="https://www.youtube.com/@camaramunicipaldeespinosa" 
              target="_blank" 
              rel="noopener noreferrer"
              className="inline-flex items-center"
            >
              <Button size="lg" className="text-white hover:opacity-90 transition-all duration-300"
                      style={{backgroundColor: '#134a9a'}}>
                <Youtube className="mr-3" size={20} />
                Ver Canal Completo no YouTube
                <ArrowRight className="ml-2" size={16} />
              </Button>
            </a>
          </div>
        </div>
      </section>

      {/* Banner de Orçamento Participativo */}
      <section className="py-16 px-4 relative overflow-hidden" 
               style={{background: 'linear-gradient(135deg, #1e40af 0%, #3b82f6 50%, #60a5fa 100%)'}}>
        {/* Efeitos decorativos de fundo */}
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-10 left-10 w-32 h-32 bg-white rounded-full blur-xl"></div>
          <div className="absolute bottom-10 right-10 w-24 h-24 bg-white rounded-full blur-lg"></div>
          <div className="absolute top-1/2 left-1/4 w-16 h-16 bg-white rounded-full blur-md"></div>
        </div>
        
        <div className="max-w-7xl mx-auto relative z-10">
          <div className="text-center">
            {/* Ícone principal */}
            <div className="inline-flex items-center justify-center w-20 h-20 bg-white/20 backdrop-blur-sm rounded-full mb-8">
              <Vote className="h-10 w-10 text-white" />
            </div>
            
            {/* Título principal */}
            <h2 className="text-4xl md:text-5xl font-bold text-white mb-6">
              Orçamento Participativo
            </h2>
            
            {/* Subtítulo */}
            <p className="text-xl md:text-2xl text-blue-100 mb-4 max-w-4xl mx-auto">
              Sua voz importa na construção do futuro de Espinosa/MG.
            </p>
            
            {/* Descrição */}
            <p className="text-lg text-blue-50 mb-10 max-w-3xl mx-auto leading-relaxed">
              Participe ativamente dos planejamentos da administração pública. 
              Suas sugestões e opiniões são fundamentais para definir as prioridades 
              e investimentos que transformarão nossa cidade.
            </p>
            
            {/* Cards de benefícios */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12 max-w-5xl mx-auto">
              <div className="bg-white/10 backdrop-blur-sm rounded-xl p-6 text-center">
                <MessageCircle className="h-8 w-8 text-white mx-auto mb-4" />
                <h3 className="text-white font-semibold mb-2">Sua Opinião Conta</h3>
                <p className="text-blue-100 text-sm">Participe das decisões que afetam diretamente sua comunidade</p>
              </div>
              <div className="bg-white/10 backdrop-blur-sm rounded-xl p-6 text-center">
                <HandHeart className="h-8 w-8 text-white mx-auto mb-4" />
                <h3 className="text-white font-semibold mb-2">Transparência Total</h3>
                <p className="text-blue-100 text-sm">Acompanhe como os recursos públicos são aplicados na cidade</p>
              </div>
              <div className="bg-white/10 backdrop-blur-sm rounded-xl p-6 text-center">
                <Building className="h-8 w-8 text-white mx-auto mb-4" />
                <h3 className="text-white font-semibold mb-2">Cidade Melhor</h3>
                <p className="text-blue-100 text-sm">Juntos construímos uma Espinosa/MG mais próspera</p>
              </div>
            </div>
            
            {/* Botão de chamada para ação */}
            <Link href="/pesquisa">
              <Button 
                size="lg"
                className="bg-white text-blue-600 hover:bg-blue-50 font-bold text-lg px-8 py-4 rounded-full 
                         shadow-2xl hover:shadow-3xl transform hover:scale-105 transition-all duration-300
                         border-2 border-white/20"
              >
                <Vote className="mr-3 h-6 w-6" />
                Participar Agora
                <ArrowRight className="ml-3 h-6 w-6" />
              </Button>
            </Link>
            
            {/* Texto adicional */}
            <p className="text-blue-100 text-sm mt-6 max-w-2xl mx-auto">
              A participação é gratuita e aberta a todos os cidadãos. 
              Faça sua voz ser ouvida e contribua para o desenvolvimento da nossa cidade!
            </p>
          </div>
        </div>
      </section>

      {/* Seção Central de Serviços */}
      <section className="py-16 bg-white">
        <div className="max-w-7xl mx-auto px-4">
          <div className="text-center mb-12">
            <div className="flex items-center justify-center mb-6">
              <div className="flex items-center space-x-3">
                <div className="w-12 h-12 rounded-lg flex items-center justify-center" style={{backgroundColor: '#134a9a'}}>
                  <Building className="h-6 w-6 text-white" />
                </div>
                <h2 className="text-3xl md:text-4xl font-bold" style={{color: '#2d3748'}}>
                  Central de Serviços
                </h2>
              </div>
            </div>

            <div className="flex justify-center space-x-8 mb-8">
              <div className="text-center">
                <span className="text-sm font-medium text-gray-600">Exibir:</span>
              </div>
              <div className="flex space-x-6">

                <button 
                  onClick={() => setActiveServiceTab('acessoRapido')}
                  className={`text-sm font-medium pb-1 transition-colors ${
                    activeServiceTab === 'acessoRapido' 
                      ? 'text-purple-600 border-b-2 border-purple-600' 
                      : 'text-gray-500 hover:text-purple-600'
                  }`}
                >
                  Acesso Rápido
                </button>
                <button 
                  onClick={() => setActiveServiceTab('servidor')}
                  className={`text-sm font-medium pb-1 transition-colors ${
                    activeServiceTab === 'servidor' 
                      ? 'text-yellow-600 border-b-2 border-yellow-600' 
                      : 'text-gray-500 hover:text-yellow-600'
                  }`}
                >
                  Servidor
                </button>
                <button 
                  onClick={() => setActiveServiceTab('empresas')}
                  className={`text-sm font-medium pb-1 transition-colors ${
                    activeServiceTab === 'empresas' 
                      ? 'text-blue-400 border-b-2 border-blue-400' 
                      : 'text-gray-500 hover:text-blue-400'
                  }`}
                >
                  Empresas
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {servicesData[activeServiceTab as keyof typeof servicesData].map((service, index) => {
              const IconComponent = service.icon;
              const cardContent = (
                <Card key={index} className="p-6 hover:shadow-lg transition-shadow duration-300 bg-gray-50 cursor-pointer">
                  <div className="flex items-start space-x-4">
                    <div className={`w-12 h-12 rounded-full ${service.color} flex items-center justify-center flex-shrink-0`}>
                      <IconComponent className="h-6 w-6 text-white" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-gray-800 mb-1">
                        {service.title}
                      </h3>
                    </div>
                  </div>
                </Card>
              );

              // Se o serviço tem URL, envolver com link
              if ((service as any).url) {
                return (
                  <a 
                    key={index} 
                    href={(service as any).url} 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="block"
                  >
                    {cardContent}
                  </a>
                );
              }

              return cardContent;
            })}
          </div>

          <div className="text-center mt-12">
            <Button 
              size="lg" 
              variant="outline" 
              className="border-2 hover:bg-gray-50 transition-all duration-300"
              style={{borderColor: '#48654e', color: '#48654e'}}
            >
              <Building className="mr-3" size={20} />
              Ver Todos os Serviços
              <ArrowRight className="ml-2" size={16} />
            </Button>
          </div>
        </div>
      </section>


    </>
  );
}