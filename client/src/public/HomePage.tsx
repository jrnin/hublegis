import React, { useState, useRef, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'wouter';
import { Helmet } from 'react-helmet';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { formatDateSafe } from '@/lib/dateUtils';
import { 
  FileText, 
  Users, 
  Zap,
  Gavel,
  FileSearch,
  Building,
  PieChart,
  Search,
  Mic,
  MicOff,
  ChevronRight,
  Pause,
  Play,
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
  Vote,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { BannerServicesSection } from "@/components/public/BannerServicesSection";
import MunicipalHighlightsSection from "@/components/public/MunicipalHighlightsSection";
import YouTubeVideosWidget from "@/components/YouTubeVideosWidget";
import { officialLinks } from "@shared/municipality";
import HomeSitePopup from "@/components/public/HomeSitePopup";
import CouncilorSection from "@/components/public/CouncilorSection";
import LatestActivitiesByType from "@/components/public/LatestActivitiesByType";
import ActivityDocumentSearchSection from "@/components/public/ActivityDocumentSearchSection";

// Função auxiliar para obter iniciais
const getInitials = (name: string) => {
  return name.split(' ').map(n => n[0]).join('').toUpperCase();
};

// Componente para a seção de vereadores com métricas interativas
const CouncilorMetricsSection = () => {
  const [selectedCouncilor, setSelectedCouncilor] = useState(null);
  const [councilorsData, setCouncilorsData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const currentYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const availableYears = Array.from({ length: 5 }, (_, i) => currentYear - i);
  const itemsPerPage = 8;

  const { data: councilorsWithMetrics, isLoading: metricsLoading } = useQuery({
    queryKey: ['/api/public/councilors-metrics', selectedYear],
    queryFn: async () => {
      const response = await fetch(`/api/public/councilors-metrics?year=${selectedYear}`);
      if (!response.ok) {
        throw new Error('Erro ao buscar métricas dos vereadores');
      }
      return response.json();
    },
    refetchInterval: 30000,
    staleTime: 0,
    refetchOnWindowFocus: true,
    refetchIntervalInBackground: true
  });

  // Calcular paginação
  const totalPages = Math.ceil((councilorsWithMetrics?.length || 0) / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const currentCouncilors = councilorsWithMetrics?.slice(startIndex, endIndex) || [];

  // Selecionar automaticamente o primeiro vereador quando os dados chegarem
  useEffect(() => {
    if (councilorsWithMetrics && councilorsWithMetrics.length > 0 && !selectedCouncilor) {
      setSelectedCouncilor(councilorsWithMetrics[0]);
    }
  }, [councilorsWithMetrics, selectedCouncilor]);

  const formatDate = (dateString: string) => formatDateSafe(dateString);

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
            <Users size={32} className="text-[#0B663C]" />
            <h2 className="text-3xl font-bold text-gray-800">Vereadores</h2>
          </div>
          <div className="flex items-center space-x-2">
            <span className="text-sm text-gray-600">Exercício:</span>
            <select
              value={selectedYear}
              onChange={(e) => {
                setSelectedYear(parseInt(e.target.value));
                setSelectedCouncilor(null);
                setCurrentPage(1);
              }}
              className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            >
              {availableYears.map((year) => (
                <option key={year} value={year}>{year}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Coluna da Esquerda - Grid de Vereadores */}
          <div className="lg:col-span-2">
            {metricsLoading ? (
              <div className="flex justify-center items-center py-16">
                <Loader2 className="h-12 w-12 animate-spin text-[#0B663C]" />
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  {currentCouncilors.map((councilor: any, index: number) => {
                    const position = getCouncilorPosition(councilor);
                    const isSelected = selectedCouncilor?.id === councilor.id;
                    
                    return (
                      <div
                        key={councilor.id}
                        className={`cursor-pointer transition-all duration-300 ${
                          isSelected ? 'ring-2 ring-[#169E58] shadow-lg' : 'hover:shadow-md'
                        }`}
                        onClick={() => setSelectedCouncilor(councilor)}
                        data-testid={`councilor-card-${councilor.id}`}
                      >
                        <Card className={`h-full ${isSelected ? 'border-[#169E58]' : 'border-gray-200'}`}>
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
                                  <div className="absolute inset-0 bg-[#0B663C] bg-opacity-30 flex items-center justify-center">
                                    <div className="bg-white rounded-full p-2 shadow-lg">
                                      <svg className="w-6 h-6 text-[#0B663C]" fill="currentColor" viewBox="0 0 20 20">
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

                {/* Controles de Paginação */}
                {totalPages > 1 && (
                  <div className="mt-6 flex items-center justify-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                      disabled={currentPage === 1}
                      data-testid="button-prev-page"
                    >
                      Anterior
                    </Button>
                    
                    <div className="flex items-center gap-1">
                      {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
                        <Button
                          key={page}
                          variant={currentPage === page ? "default" : "outline"}
                          size="sm"
                          onClick={() => setCurrentPage(page)}
                          className={currentPage === page ? "bg-[#0B663C] hover:bg-[#169E58]" : ""}
                          data-testid={`button-page-${page}`}
                        >
                          {page}
                        </Button>
                      ))}
                    </div>
                    
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                      disabled={currentPage === totalPages}
                      data-testid="button-next-page"
                    >
                      Próxima
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Coluna da Direita - Painel de Detalhes */}
          <div className="lg:col-span-1">
            {selectedCouncilor ? (
              <Card className="h-full">
                <CardHeader className="pb-4">
                  <div className="text-center">
                    <h3 className="text-lg font-bold text-[#0B663C]">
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
                    <div className="text-xs text-gray-500">*exercício de {selectedYear}</div>
                    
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
                      className="w-full bg-[#0B663C] hover:bg-[#169E58] text-white"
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

  const formatDate = (dateString: string) => formatDateSafe(dateString);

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
  icon: React.ElementType;
  href: string;
  external?: boolean;
}

const QuickServiceCard = ({ title, icon: Icon, href, external = false }: QuickServiceCardProps) => {
  const card = (
    <Card className="h-full border border-[#e1e7e1] bg-white shadow-sm transition-all duration-200 group-hover:-translate-y-0.5 group-hover:shadow-md motion-reduce:transition-none">
      <CardContent className="flex min-h-[88px] items-center gap-3 p-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-[#0B663C] text-white" style={{ backgroundImage: 'var(--public-action-gradient)' }}>
          <Icon size={22} strokeWidth={1.9} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1 text-sm font-semibold leading-snug text-[#253529]">
          {title}
        </span>
        <ChevronRight
          size={18}
          className="shrink-0 text-gray-500 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
          aria-hidden="true"
        />
      </CardContent>
    </Card>
  );

  if (external) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        aria-label={`${title} (abre em nova aba)`}
        className="group block rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-500"
      >
        {card}
      </a>
    );
  }

  return (
    <Link
      href={href}
      aria-label={title}
      className="group block rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-500"
    >
      {card}
    </Link>
  );
};

const getPlainNewsText = (value: unknown): string => {
  if (typeof value !== "string" || !value) return "";

  let text = value;
  for (let pass = 0; pass < 3; pass += 1) {
    const document = new DOMParser().parseFromString(text, "text/html");
    document.querySelectorAll("script, style").forEach((element) => element.remove());
    const nextText = document.body.textContent || "";
    if (nextText === text) break;
    text = nextText;
  }

  return text.replace(/\s+/g, " ").trim();
};

const getNewsExcerpt = (article: { excerpt?: unknown; content?: unknown }, maxLength: number) => {
  const text = getPlainNewsText(article.excerpt) || getPlainNewsText(article.content);
  return text.length > maxLength ? `${text.slice(0, maxLength).trimEnd()}…` : text;
};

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

// Serviços reais disponíveis no portal e usados nos acessos diretos da página inicial.
const quickServices = [
  {
    title: "Transparência",
    keywords: "portal da transparência, despesas, receitas, orçamento público",
    icon: PieChart,
    href: officialLinks.transparency,
    external: true
  },
  {
    title: "Emendas impositivas",
    keywords: "emendas parlamentares exercício vereador valores destinatário",
    icon: DollarSign,
    href: "/emendas-publicas",
  },
  {
    title: "Atividades",
    keywords: "atividades legislativas proposições projetos leis",
    icon: Gavel,
    href: "/public/atividades"
  },
  {
    title: "Sessões",
    keywords: "sessões legislativas plenário reuniões",
    icon: Zap,
    href: "/public/sessoes"
  },
  {
    title: "Documentos",
    keywords: "documentos públicos atas arquivos",
    icon: FileText,
    href: "/public/documentos"
  },
  {
    title: "Estrutura Organizacional",
    keywords: "organograma estrutura da câmara",
    icon: Gavel,
    href: officialLinks.organization,
      external: true,
  },
  {
    title: "Licitações",
    keywords: "licitações contratos compras processos",
    icon: FileSearch,
    href: "/licitacoes",
    external: false,
  },
  {
    title: "Recursos Humanos",
    keywords: "servidores folha pessoal salários",
    icon: PieChart,
    href: officialLinks.staff,
      external: true,
  },
  {
    title: "Controle Interno",
    keywords: "auditoria controle interno documentos",
    icon: Building,
    href: "/documentos?tipo=Controle%20Interno"
  }
];

type SpeechRecognitionResultLike = ArrayLike<{ transcript: string }>;
type SpeechRecognitionResultEventLike = {
  results: ArrayLike<SpeechRecognitionResultLike>;
};
type SpeechRecognitionErrorEventLike = { error: string };
type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionResultEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type SpeechRecognitionConstructorLike = new () => SpeechRecognitionLike;
type SpeechRecognitionWindow = Window & {
  SpeechRecognition?: SpeechRecognitionConstructorLike;
  webkitSpeechRecognition?: SpeechRecognitionConstructorLike;
};

const getSpeechRecognitionConstructor = () => {
  if (typeof window === 'undefined') return undefined;
  const speechWindow = window as SpeechRecognitionWindow;
  return speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
};

export default function HomePage() {
  const [serviceSearch, setServiceSearch] = useState('');
  const [activeFeaturedSlideIndex, setActiveFeaturedSlideIndex] = useState(0);
  const [isFeaturedAutoplayPaused, setIsFeaturedAutoplayPaused] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
  const [isListening, setIsListening] = useState(false);
  const [voiceSearchError, setVoiceSearchError] = useState('');
  const speechRecognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const [isCompactSearchViewport, setIsCompactSearchViewport] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(max-width: 420px)').matches
  );
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
  const normalizedServiceSearch = serviceSearch
    .trim()
    .toLocaleLowerCase('pt-BR')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '');
  const filteredQuickServices = quickServices.filter(service =>
    `${service.title} ${service.keywords}`
      .toLocaleLowerCase('pt-BR')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .includes(normalizedServiceSearch)
  );
  const displayedQuickServices = normalizedServiceSearch
    ? filteredQuickServices
    : filteredQuickServices.slice(0, 8);

  useEffect(() => {
    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const compactViewport = window.matchMedia('(max-width: 420px)');
    const updateMotionPreference = (event: MediaQueryListEvent) => {
      setPrefersReducedMotion(event.matches);
    };
    const updateCompactViewport = (event: MediaQueryListEvent) => {
      setIsCompactSearchViewport(event.matches);
    };

    setPrefersReducedMotion(motionPreference.matches);
    setIsCompactSearchViewport(compactViewport.matches);
    motionPreference.addEventListener('change', updateMotionPreference);
    compactViewport.addEventListener('change', updateCompactViewport);
    return () => {
      motionPreference.removeEventListener('change', updateMotionPreference);
      compactViewport.removeEventListener('change', updateCompactViewport);
      const recognition = speechRecognitionRef.current;
      if (recognition) {
        recognition.onstart = null;
        recognition.onresult = null;
        recognition.onerror = null;
        recognition.onend = null;
        recognition.abort();
        speechRecognitionRef.current = null;
      }
    };
  }, []);

  const cancelVoiceSearch = () => {
    const recognition = speechRecognitionRef.current;
    if (!recognition) return;

    recognition.onstart = null;
    recognition.onresult = null;
    recognition.onerror = null;
    recognition.onend = null;
    speechRecognitionRef.current = null;
    recognition.abort();
    setIsListening(false);
  };

  const handleVoiceSearch = () => {
    const SpeechRecognition = getSpeechRecognitionConstructor();
    if (!SpeechRecognition) {
      setVoiceSearchError(
        'A busca por voz não está disponível neste navegador. Você ainda pode digitar sua busca.'
      );
      return;
    }

    const activeRecognition = speechRecognitionRef.current;
    if (activeRecognition) {
      activeRecognition.stop();
      setIsListening(false);
      return;
    }

    setVoiceSearchError('');
    const recognition = new SpeechRecognition();
    recognition.lang = 'pt-BR';
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.onstart = () => setIsListening(true);
    recognition.onresult = event => {
      const transcript = Array.from(event.results)
        .map(result => result[0]?.transcript ?? '')
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();

      if (transcript) {
        setServiceSearch(transcript);
        setVoiceSearchError('');
      }
    };
    recognition.onerror = event => {
      const messages: Record<string, string> = {
        'not-allowed': 'Permita o acesso ao microfone no navegador para buscar por voz.',
        'service-not-allowed': 'O navegador não permitiu iniciar a busca por voz.',
        'no-speech': 'Não detectei fala. Toque no microfone para tentar novamente.',
        'audio-capture': 'Nenhum microfone foi encontrado neste dispositivo.',
        network: 'Não foi possível transcrever a fala. Verifique sua conexão e tente novamente.'
      };
      setVoiceSearchError(
        messages[event.error] ?? 'Não foi possível iniciar a busca por voz. Tente novamente.'
      );
      setIsListening(false);
    };
    recognition.onend = () => {
      setIsListening(false);
      if (speechRecognitionRef.current === recognition) {
        speechRecognitionRef.current = null;
      }
    };

    speechRecognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      speechRecognitionRef.current = null;
      setIsListening(false);
      setVoiceSearchError('Não foi possível ativar o microfone. Tente novamente.');
    }
  };

  const { data: councilors = [], isLoading: councilorLoading } = useQuery({
    queryKey: ['/api/public/councilors'],
    enabled: true,
    refetchInterval: 30000, // Refetch a cada 30 segundos
    staleTime: 0, // Dados considerados obsoletos imediatamente
    refetchOnWindowFocus: true, // Refetch quando a janela ganhar foco
    refetchIntervalInBackground: true // Continua refetch em background
  });

  const { data: newsResponse, isLoading: newsLoading, isError: newsError, refetch: refetchNews } = useQuery({
    queryKey: ['/api/public/news'],
    enabled: true,
    refetchInterval: 30000, // Refetch a cada 30 segundos
    staleTime: 0, // Dados considerados obsoletos imediatamente
    refetchOnWindowFocus: true, // Refetch quando a janela ganhar foco
    refetchIntervalInBackground: true // Continua refetch em background
  });

  // Query específica para notícias em destaque (coluna principal)
  const { data: featuredNewsResponse, isLoading: featuredNewsLoading, isError: featuredNewsError, refetch: refetchFeaturedNews } = useQuery({
    queryKey: ['/api/public/news', { featured: 'true' }],
    queryFn: async () => {
      const response = await fetch('/api/public/news?featured=true&limit=4');
      if (!response.ok) throw new Error('Erro ao carregar notícias em destaque');
      return response.json();
    },
    enabled: true,
    refetchInterval: 30000,
    staleTime: 0,
    refetchOnWindowFocus: true,
    refetchIntervalInBackground: true
  });

  const news = (newsResponse as any)?.articles || [];
  const featuredNews = (featuredNewsResponse as any)?.articles || [];
  const featuredNewsIds = new Set(featuredNews.map((item: any) => item.id));
  const recentNewsNotFeatured = news.filter((item: any) => !featuredNewsIds.has(item.id));
  const homepageFeaturedSlides = [
    ...featuredNews,
    ...(featuredNews.length < 2
      ? recentNewsNotFeatured.slice(0, 2 - featuredNews.length)
      : []),
  ].slice(0, 4);
  const homepageHeroNews = homepageFeaturedSlides[activeFeaturedSlideIndex] || homepageFeaturedSlides[0];
  const homepageFeaturedIds = new Set(homepageFeaturedSlides.map((item: any) => item.id));
  const homepageLatestNews = news
    .filter((item: any) => !homepageFeaturedIds.has(item.id))
    .slice(0, 3);

  useEffect(() => {
    if (activeFeaturedSlideIndex >= homepageFeaturedSlides.length && activeFeaturedSlideIndex !== 0) {
      setActiveFeaturedSlideIndex(0);
    }
  }, [activeFeaturedSlideIndex, homepageFeaturedSlides.length]);

  useEffect(() => {
    if (
      homepageFeaturedSlides.length < 2 ||
      isFeaturedAutoplayPaused ||
      prefersReducedMotion
    ) {
      return;
    }

    const timer = window.setTimeout(() => {
      setActiveFeaturedSlideIndex(index => (index + 1) % homepageFeaturedSlides.length);
    }, 8000);

    return () => window.clearTimeout(timer);
  }, [
    activeFeaturedSlideIndex,
    homepageFeaturedSlides.length,
    isFeaturedAutoplayPaused,
    prefersReducedMotion,
  ]);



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
        <title>Câmara Municipal de Urânia/SP</title>
        <meta name="description" content="Portal público do Sistema Legislativo Municipal de Urânia/SP. Acesse informações sobre vereadores, documentos, atividades legislativas e mais." />
      </Helmet>

      <HomeSitePopup />

      {/* Busca centralizada sobre o vídeo */}
      <section
        aria-label="Busca de serviços públicos"
        className="relative isolate flex min-h-[430px] items-center justify-center overflow-hidden bg-[#0B663C] md:min-h-[500px]"
      >
        <div className="absolute inset-0 z-0 flex items-center justify-center overflow-hidden" aria-hidden="true">
          <iframe
            key={prefersReducedMotion ? 'reduced-motion' : 'autoplay'}
            className="pointer-events-none"
            style={{
              width: '100vw',
              height: '56.25vw',
              minHeight: '100vh',
              minWidth: '177.78vh',
              objectFit: 'cover'
            }}
            src={`https://www.youtube.com/embed/kRh1kvshrm8?autoplay=${prefersReducedMotion ? 0 : 1}&mute=1&loop=1&controls=0&showinfo=0&rel=0&iv_load_policy=3&modestbranding=1&playsinline=1&playlist=kRh1kvshrm8&start=4&end=32`}
            title="Vídeo decorativo da Câmara Municipal de Urânia, sem áudio"
            frameBorder="0"
            allow="autoplay; encrypted-media; picture-in-picture"
            tabIndex={-1}
          />
        </div>

        <div
          className="absolute inset-0 z-10 bg-gradient-to-b from-black/45 via-black/40 to-black/60"
          aria-hidden="true"
        />

        <div className="relative z-20 mx-auto w-[calc(100%-2.5rem)] max-w-5xl py-16">
          <form
            role="search"
            className="mx-auto flex min-h-[62px] w-full max-w-[760px] items-center gap-2 rounded-full border border-white/90 bg-white p-1.5 shadow-[0_12px_34px_rgba(13,31,45,0.24)] focus-within:outline focus-within:outline-4 focus-within:outline-offset-4 focus-within:outline-amber-400 max-[420px]:w-[calc(100%-4rem)]"
            onSubmit={event => {
              event.preventDefault();
              speechRecognitionRef.current?.stop();
              setIsListening(false);
              document.getElementById('quick-services-results')?.scrollIntoView({
                behavior: prefersReducedMotion ? 'auto' : 'smooth',
                block: 'start'
              });
            }}
          >
            <label className="sr-only" htmlFor="homepage-service-search">
              Buscar serviços públicos
            </label>
            <input
              id="homepage-service-search"
              type="search"
              value={serviceSearch}
              onChange={event => {
                cancelVoiceSearch();
                setVoiceSearchError('');
                setServiceSearch(event.target.value);
              }}
              placeholder={isCompactSearchViewport ? 'Buscar...' : 'O que você deseja encontrar hoje?'}
              autoComplete="off"
              aria-describedby="homepage-service-search-help"
              className="h-12 min-w-0 flex-1 rounded-full border-0 bg-transparent px-4 text-base text-slate-900 placeholder:text-slate-700 focus:outline-none"
            />
            <span id="homepage-service-search-help" className="sr-only">
              A busca filtra os serviços rápidos exibidos abaixo. A fala pode ser processada pelo serviço de reconhecimento de voz do navegador.
            </span>
            <button
              type="button"
              aria-label="Busca por voz"
              aria-pressed={isListening}
              aria-describedby={voiceSearchError ? 'homepage-voice-search-status' : 'homepage-service-search-help'}
              title={isListening ? 'Parar busca por voz' : 'Iniciar busca por voz'}
              onClick={handleVoiceSearch}
              className={`grid h-12 w-12 shrink-0 place-items-center rounded-full transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 motion-reduce:transition-none ${
                isListening
                  ? 'bg-red-100 text-red-700 hover:bg-red-200'
                  : 'text-[#0B663C] hover:bg-green-50'
              }`}
            >
              {isListening
                ? <MicOff size={21} strokeWidth={2.25} aria-hidden="true" />
                : <Mic size={21} strokeWidth={2.25} aria-hidden="true" />}
            </button>
            <button
              type="submit"
              aria-label="Pesquisar serviços"
              className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#0B663C] text-white transition-colors hover:bg-[#084d2e] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 motion-reduce:transition-none"
            >
              <Search size={21} strokeWidth={2.5} aria-hidden="true" />
            </button>
          </form>

          {(isListening || voiceSearchError) && (
            <p
              id="homepage-voice-search-status"
              role="status"
              aria-live="polite"
              aria-atomic="true"
              className="mt-2 text-center text-sm font-medium text-white [text-shadow:0_1px_6px_rgba(0,0,0,0.65)]"
            >
              {voiceSearchError || 'Ouvindo em português. A fala pode ser processada pelo serviço de reconhecimento do navegador.'}
            </p>
          )}

          <div
            role="group"
            aria-label="Acesso rápido"
            className="mt-3 flex flex-wrap items-center justify-center gap-2"
          >
            <span className="px-1 text-sm font-semibold text-white [text-shadow:0_1px_6px_rgba(0,0,0,0.45)]">
              Acesso rápido
            </span>
            {quickServices.slice(0, 4).map(service => {
              const className = "inline-flex min-h-10 items-center justify-center rounded-full border border-white/90 bg-white/95 px-3.5 py-2 text-sm font-semibold text-[#21342b] transition hover:-translate-y-0.5 hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 motion-reduce:transition-none";
              return service.external ? (
                <a
                  key={service.title}
                  href={service.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`${service.title} (abre em nova aba)`}
                  className={className}
                >
                  {service.title}
                </a>
              ) : (
                <Link
                  key={service.title}
                  href={service.href}
                  aria-label={service.title}
                  className={className}
                >
                  {service.title}
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      <section
        id="quick-services-results"
        aria-label="Acessos diretos aos serviços"
        className="relative z-10 mx-auto -mt-12 mb-6 w-[calc(100%-2rem)] max-w-7xl scroll-mt-20 rounded-2xl border border-[#e1e7e1] bg-[#f7f8f5] p-4 shadow-xl sm:px-6 sm:py-6"
      >
        <div className="mb-4 flex items-center gap-4">
          <span className="text-xs font-bold uppercase tracking-[0.08em] text-[#203e32]">Acessos diretos</span>
          <span className="h-px flex-1 bg-[#e1e7e1]" aria-hidden="true" />
        </div>
        {displayedQuickServices.length > 0 ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {displayedQuickServices.map(service => <QuickServiceCard key={service.title} {...service} />)}
          </div>
        ) : (
          <p className="py-6 text-center text-sm text-gray-600">Nenhum serviço encontrado. Tente outro termo.</p>
        )}
        {serviceSearch.trim() && (
          <p className="mt-3 text-xs text-gray-600" role="status" aria-live="polite">
            {filteredQuickServices.length} de {quickServices.length} serviços encontrados
          </p>
        )}
      </section>

      <section
        aria-labelledby="homepage-news-heading"
        className="bg-[#f6f8f5] px-4 pb-12 pt-6 sm:pb-16 sm:pt-8"
      >
        <div className="mx-auto max-w-7xl">
          <header className="mb-7 flex flex-col gap-4 border-b border-[#dfe7df] pb-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 id="homepage-news-heading" className="text-2xl font-bold text-[#203e32] sm:text-3xl">
                Notícias e publicações
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-[#59675e] sm:text-base">
                Acompanhe decisões, projetos e informações oficiais de Urânia.
              </p>
            </div>
            <Link
              href="/noticias"
              className="inline-flex min-h-11 items-center gap-2 self-start rounded-lg border border-[#cbd8cc] bg-white px-4 py-2 text-sm font-semibold text-[#315f49] transition-colors hover:border-[#0B663C] hover:bg-[#eef4ed] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B663C] sm:self-auto"
            >
              Ver todas <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </header>

          {(newsLoading || featuredNewsLoading) ? (
            <div className="grid gap-5 lg:grid-cols-[1.35fr_0.85fr]" aria-label="Carregando notícias" aria-busy="true">
              <div className="h-[360px] animate-pulse rounded-2xl bg-[#e4ebe4]" />
              <div className="space-y-4">
                {[1, 2, 3].map((item) => (
                  <div key={item} className="h-[108px] animate-pulse rounded-xl bg-[#e4ebe4]" />
                ))}
              </div>
            </div>
          ) : !homepageHeroNews && (newsError || featuredNewsError) ? (
            <div role="alert" className="rounded-2xl border border-[#e5d9c4] bg-[#fffdf8] px-6 py-10 text-center">
              <Newspaper className="mx-auto mb-3 h-9 w-9 text-[#9b8155]" aria-hidden="true" />
              <h3 className="font-semibold text-[#314238]">Não foi possível carregar as notícias</h3>
              <p className="mt-1 text-sm text-[#66736a]">Tente novamente em instantes.</p>
              <Button
                type="button"
                variant="outline"
                className="mt-4 min-h-11 border-[#b8c8b9] text-[#315f49]"
                onClick={() => {
                  void refetchNews();
                  void refetchFeaturedNews();
                }}
              >
                Tentar novamente
              </Button>
            </div>
          ) : homepageHeroNews ? (
            <div className="grid gap-5 lg:grid-cols-[1.35fr_0.85fr]">
              <article
                key={homepageHeroNews.id}
                className="group relative block min-h-[350px] animate-[fadeIn_450ms_ease-out] overflow-hidden rounded-2xl bg-[#203e32] shadow-[0_12px_32px_rgba(34,58,43,0.13)] motion-reduce:animate-none sm:min-h-[420px]"
              >
                <div
                  className="absolute inset-0 bg-[radial-gradient(ellipse_at_75%_25%,rgba(178,138,72,0.32),transparent_42%),linear-gradient(135deg,#315f49,#183c2d)]"
                  aria-hidden="true"
                />
                {(homepageHeroNews.coverImage || homepageHeroNews.imageUrl) && (
                  <img
                    src={homepageHeroNews.coverImage || homepageHeroNews.imageUrl}
                    alt=""
                    onError={event => {
                      event.currentTarget.style.display = "none";
                    }}
                    className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-[#10271d]/95 via-[#10271d]/35 to-transparent" aria-hidden="true" />
                <div className="absolute inset-x-0 bottom-0 p-5 sm:p-8">
                  <Link
                    href={`/noticias/${homepageHeroNews.id}`}
                    aria-label={`Ler notícia: ${homepageHeroNews.title}`}
                    className="block rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
                  >
                    <span className="mb-4 inline-flex rounded-full border border-white/35 bg-white/10 px-3 py-1 text-xs font-semibold text-white backdrop-blur-sm">
                      {homepageHeroNews.category?.name || homepageHeroNews.category || 'Notícia'}
                    </span>
                    <h3 className="max-w-3xl text-2xl font-bold leading-tight text-white sm:text-3xl">
                      {homepageHeroNews.title}
                    </h3>
                    <p className="mt-3 max-w-2xl text-sm leading-6 text-white/85 line-clamp-3 sm:text-base">
                      {getNewsExcerpt(homepageHeroNews, 210)}
                    </p>
                  </Link>
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-white/20 pt-4">
                    <time className="text-xs font-medium text-white/75 sm:text-sm">
                      {formatDate(homepageHeroNews.publishedAt || homepageHeroNews.createdAt || homepageHeroNews.date)}
                    </time>
                    <div className="flex items-center gap-4">
                      {homepageFeaturedSlides.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setIsFeaturedAutoplayPaused(value => !value)}
                          aria-label={isFeaturedAutoplayPaused ? "Retomar slides automáticos" : "Pausar slides automáticos"}
                          aria-pressed={isFeaturedAutoplayPaused}
                          className="inline-flex min-h-9 items-center gap-2 rounded-full border border-white/35 bg-white/10 px-3 text-xs font-semibold text-white backdrop-blur-sm transition-colors hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                        >
                          {isFeaturedAutoplayPaused
                            ? <Play size={14} aria-hidden="true" />
                            : <Pause size={14} aria-hidden="true" />}
                          {isFeaturedAutoplayPaused ? "Reproduzir" : "Pausar"}
                        </button>
                      )}
                      <Link
                        href={`/noticias/${homepageHeroNews.id}`}
                        className="inline-flex items-center gap-2 text-sm font-semibold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
                      >
                        Ler notícia <ArrowRight size={16} aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                  {homepageFeaturedSlides.length > 1 && (
                    <div className="mt-4 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-2" role="group" aria-label="Selecionar notícia em destaque">
                        {homepageFeaturedSlides.map((slide: any, index: number) => (
                          <button
                            key={slide.id}
                            type="button"
                            onClick={() => setActiveFeaturedSlideIndex(index)}
                            aria-label={`Mostrar notícia ${index + 1}: ${slide.title}`}
                            aria-pressed={index === activeFeaturedSlideIndex}
                            className={`h-2.5 rounded-full transition-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white motion-reduce:transition-none ${
                              index === activeFeaturedSlideIndex
                                ? "w-7 bg-white"
                                : "w-2.5 bg-white/55 hover:bg-white/80"
                            }`}
                          />
                        ))}
                      </div>
                      <span className="text-xs font-medium text-white/75" aria-label={`Slide ${activeFeaturedSlideIndex + 1} de ${homepageFeaturedSlides.length}`}>
                        {activeFeaturedSlideIndex + 1} / {homepageFeaturedSlides.length}
                      </span>
                    </div>
                  )}
                </div>
              </article>

              <div className="flex flex-col rounded-2xl border border-[#e0e8df] bg-white p-4 shadow-[0_8px_24px_rgba(34,58,43,0.06)] sm:p-5">
                <div className="mb-3 flex items-center justify-between border-b border-[#e8ede7] pb-3">
                  <h3 className="text-sm font-bold uppercase tracking-[0.12em] text-[#52675a]">Mais recentes</h3>
                  <span className="text-xs text-[#89958b]">Atualizações oficiais</span>
                </div>
                {homepageLatestNews.length > 0 ? (
                  <div className="divide-y divide-[#e8ede7]">
                    {homepageLatestNews.map((item: any) => (
                      <Link
                        key={item.id}
                        href={`/noticias/${item.id}`}
                        className="group flex min-h-[105px] items-start gap-4 py-4 first:pt-2 last:pb-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B663C]"
                      >
                        <div className="relative h-[76px] w-[92px] shrink-0 overflow-hidden rounded-lg bg-[#edf2ed]">
                          <div className="absolute inset-0 grid place-items-center text-[#789080]" aria-hidden="true">
                            <Newspaper size={23} />
                          </div>
                          {(item.coverImage || item.imageUrl) && (
                            <img
                              src={item.coverImage || item.imageUrl}
                              alt=""
                              loading="lazy"
                              onError={event => {
                                event.currentTarget.style.display = "none";
                              }}
                              className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                            />
                          )}
                        </div>
                        <span className="min-w-0 flex-1">
                          <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8b754d]">
                            {item.category?.name || item.category || 'Notícia'}
                          </span>
                          <span className="block font-semibold leading-snug text-[#273d30] transition-colors group-hover:text-[#0B663C] line-clamp-2">
                            {item.title}
                          </span>
                          <time className="mt-2 block text-xs text-[#7b877e]">
                            {formatDate(item.publishedAt || item.createdAt || item.date)}
                          </time>
                        </span>
                        <ChevronRight size={17} className="mt-5 shrink-0 text-[#9aaa9c] transition-transform group-hover:translate-x-1 group-hover:text-[#0B663C]" aria-hidden="true" />
                      </Link>
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
                    <Newspaper className="mb-3 h-8 w-8 text-[#9aaa9c]" aria-hidden="true" />
                    <p className="text-sm font-medium text-[#53645a]">Mais notícias em breve.</p>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-[#cbd8cc] bg-white px-6 py-12 text-center">
              <Newspaper className="mx-auto mb-3 h-9 w-9 text-[#9aaa9c]" aria-hidden="true" />
              <h3 className="font-semibold text-[#314238]">Ainda não há notícias publicadas</h3>
              <p className="mt-1 text-sm text-[#6e7b71]">As atualizações oficiais aparecerão aqui.</p>
            </div>
          )}
        </div>
      </section>

      {/* Banner compacto de Orçamento Participativo */}
      <section
        className="relative isolate overflow-hidden px-5 py-7 text-white sm:px-8 sm:py-8"
        aria-labelledby="participatory-budget-title"
        style={{ background: "var(--public-action-gradient)" }}
      >
        <span
          className="pointer-events-none absolute -left-12 -top-16 h-48 w-48 rounded-full bg-white/10 blur-3xl"
          aria-hidden="true"
        />
        <span
          className="pointer-events-none absolute -bottom-20 right-4 h-48 w-48 rounded-full bg-sky-100/10 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative mx-auto max-w-6xl">
          <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between md:gap-8">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-4 sm:gap-5">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/20 backdrop-blur-sm sm:h-14 sm:w-14">
                  <Vote className="h-7 w-7 text-white" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="mb-1 text-xs font-semibold uppercase tracking-[0.15em] text-green-100">
                    Participe das decisões da cidade
                  </p>
                  <h2
                    id="participatory-budget-title"
                    className="text-2xl font-bold leading-tight tracking-tight sm:text-3xl"
                  >
                    Orçamento Participativo
                  </h2>
                  <p className="mt-1 text-sm text-green-100 sm:text-base">
                    Sua voz importa na construção do futuro de Urânia/SP.
                  </p>
                </div>
              </div>
              <p className="mt-4 max-w-3xl text-sm leading-relaxed text-green-50 sm:pl-[4.75rem]">
                Participe ativamente dos planejamentos da administração pública. Suas sugestões e opiniões
                são fundamentais para definir as prioridades e investimentos que transformarão nossa cidade.
              </p>
            </div>

            <div className="flex shrink-0 flex-col items-stretch gap-2 pl-0 sm:pl-[4.75rem] md:items-end md:pl-0">
              <Link
                href="/pesquisa"
                className="inline-flex min-h-12 items-center justify-center gap-3 rounded-full bg-white px-6 py-3 font-bold text-[#0B663C] shadow-lg transition duration-200 hover:-translate-y-0.5 hover:bg-green-50 focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-white"
              >
                <Vote className="h-5 w-5" aria-hidden="true" />
                Participar Agora
                <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </Link>
            </div>
          </div>

        </div>
      </section>

      {/* Seção: Atividades Legislativas por Tipo */}
      <section className="py-16 bg-gray-50">
        <div className="max-w-7xl mx-auto px-4">
          <LatestActivitiesByType />
        </div>
      </section> 
      <ActivityDocumentSearchSection />

      <BannerServicesSection
        services={quickServices.slice(0, 8)}
        resultSummary="Encontre os principais serviços da Câmara em um só lugar."
      />

      {/* Seção de Vereadores com Métricas Interativas */}
      <CouncilorSection />

      <MunicipalHighlightsSection />

    </>
  );
}
