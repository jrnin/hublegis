import React, { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useParams, Link } from 'wouter';
import { Helmet } from 'react-helmet';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { formatEventDateSafe } from "@/lib/dateUtils";
import logoPath from '@assets/urania-crest-transparent.png';
import { 
  Calendar, 
  Clock, 
  MapPin, 
  ArrowLeft, 
  ExternalLink,
  Loader2,
  AlertCircle,
  FileText,
  Users,
  Vote,
  Activity,
  GitCommit,
  Download,
  Eye,
  CheckCircle,
  XCircle,
  Clock as ClockIcon,
  Image as ImageIcon,
  FileDown,
  X,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { sessionAgendaStatusLabels } from "@shared/sessionAgendas";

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

export default function EventDetailsPage() {
  const { id } = useParams();
  const [activeTab, setActiveTab] = useState('overview');
  const [selectedImage, setSelectedImage] = useState<any>(null);
  const [imageDialogOpen, setImageDialogOpen] = useState(false);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  
  // Fetch comprehensive event details with activities, documents, attendance
  const { data: eventDetails, isLoading, error } = useQuery({
    queryKey: ['/api/public/events', id, 'details'],
    queryFn: async () => {
      const response = await fetch(`/api/public/events/${id}/details`);
      if (response.status === 404) {
        throw new Error('Evento não encontrado');
      }
      if (!response.ok) {
        throw new Error('Não foi possível carregar os detalhes do evento');
      }
      return response.json();
    },
    enabled: !!id
  });

  const { data: publicAgenda, isError: publicAgendaError } = useQuery({
    queryKey: ['/api/public/events', id, 'agenda'],
    queryFn: async () => {
      const response = await fetch(`/api/public/events/${id}/agenda`);
      if (!response.ok) throw new Error('Não foi possível carregar a pauta da sessão.');
      return response.json();
    },
    enabled: !!id
  });

  useEffect(() => {
    if (!publicAgenda || window.location.hash !== '#pauta') return;
    document.getElementById('pauta')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [publicAgenda]);

  // Fetch voting statistics for activities
  const { data: votingStats, isLoading: loadingVotingStats } = useQuery({
    queryKey: ['/api/public/events', id, 'voting-stats'],
    queryFn: async () => {
      if (!eventDetails?.activities) return [];
      
      const promises = eventDetails.activities.map(async (activity: any) => {
        try {
          const response = await fetch(`/api/public/activities/${activity.id}/votes/stats?eventId=${id}`);
          if (!response.ok) return null;
          const stats = await response.json();
          return {
            activityId: activity.id,
            activity: activity,
            ...stats
          };
        } catch (error) {
          console.error(`Error fetching voting stats for activity ${activity.id}:`, error);
          return null;
        }
      });
      
      const results = await Promise.all(promises);
      return results.filter(Boolean);
    },
    enabled: !!eventDetails?.activities && activeTab === 'voting'
  });

  const { data: sessionVotingRounds = [], isLoading: loadingSessionVotingRounds } = useQuery({
    queryKey: ['/api/public/events', id, 'session-votes'],
    queryFn: async () => {
      const response = await fetch(`/api/public/events/${id}/session-votes`);
      if (!response.ok) throw new Error('Não foi possível carregar os votos nominais da sessão.');
      return response.json();
    },
    enabled: !!id && activeTab === 'voting',
    refetchInterval: activeTab === 'voting' ? 15000 : false,
  });

  // Fetch event images
  const { data: eventImages = [], isLoading: loadingImages } = useQuery({
    queryKey: ['/api/public/events', id, 'images'],
    queryFn: async () => {
      try {
        const response = await fetch(`/api/events/${id}/images`);
        if (!response.ok) return [];
        return response.json();
      } catch (error) {
        console.error('Error fetching event images:', error);
        return [];
      }
    },
    enabled: !!id
  });

  // Navigation functions for image gallery
  const nextImage = () => {
    if (eventImages.length > 0) {
      const nextIndex = (currentImageIndex + 1) % eventImages.length;
      setCurrentImageIndex(nextIndex);
      setSelectedImage(eventImages[nextIndex]);
    }
  };

  const prevImage = () => {
    if (eventImages.length > 0) {
      const prevIndex = (currentImageIndex - 1 + eventImages.length) % eventImages.length;
      setCurrentImageIndex(prevIndex);
      setSelectedImage(eventImages[prevIndex]);
    }
  };

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (imageDialogOpen) {
        switch (event.key) {
          case 'ArrowRight':
            event.preventDefault();
            nextImage();
            break;
          case 'ArrowLeft':
            event.preventDefault();
            prevImage();
            break;
          case 'Escape':
            event.preventDefault();
            setImageDialogOpen(false);
            break;
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [imageDialogOpen, currentImageIndex, eventImages]);

  // Handle image selection
  const handleImageClick = (image: any, index: number) => {
    setSelectedImage(image);
    setCurrentImageIndex(index);
    setImageDialogOpen(true);
  };

  // Extract data from comprehensive response
  const event = eventDetails;
  const activities = eventDetails?.activities || [];
  const documents = eventDetails?.documents || [];
  const attendance = eventDetails?.attendance || [];
  const legislature = eventDetails?.legislature;

  // Using centralized date formatting utility

  const getStatusColor = (status: string) => {
    switch (status?.toLowerCase()) {
      case 'aberto':
        return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'andamento':
        return 'bg-yellow-100 text-yellow-800 border-yellow-200';
      case 'concluido':
        return 'bg-green-100 text-green-800 border-green-200';
      case 'cancelado':
        return 'bg-red-100 text-red-800 border-red-200';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  const getYouTubeEmbedUrl = (url: string): string | undefined => {
    if (!url) return undefined;
    
    // Extract video ID from various YouTube URL formats
    const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/;
    const match = url.match(regExp);
    
    if (match && match[2].length === 11) {
      return `https://www.youtube.com/embed/${match[2]}`;
    }
    
    return undefined;
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="h-12 w-12 animate-spin mx-auto mb-4" style={{color: '#1c398e'}} />
          <p className="text-gray-600">Carregando detalhes do evento...</p>
        </div>
      </div>
    );
  }

  if (error || !event) {
    const eventNotFound = error instanceof Error && error.message === 'Evento não encontrado';
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center max-w-md mx-auto p-6">
          <AlertCircle className="h-16 w-16 text-red-500 mx-auto mb-4" />
          <h1 className="text-2xl font-bold text-gray-900 mb-2">
            {eventNotFound ? 'Evento não encontrado' : 'Não foi possível carregar o evento'}
          </h1>
          <p className="text-gray-600 mb-6">
            {eventNotFound
              ? 'O evento que você está procurando não existe ou foi removido.'
              : 'Ocorreu um erro ao buscar os detalhes. Tente novamente em instantes.'}
          </p>
          <Link href="/">
            <Button>
              <ArrowLeft className="mr-2 h-4 w-4" />
              Voltar ao início
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <>
      <Helmet>
        <title>{event.title} - Portal Público</title>
        <meta name="description" content={`Detalhes do evento: ${event.title}. ${event.description}`} />
      </Helmet>

      <div className="min-h-screen bg-gray-50">
        {/* Header */}
        <div className="bg-white border-b">
          <div className="max-w-7xl mx-auto px-4 py-6">
            <div className="flex items-center justify-between">
              <Link href="/">
                <Button variant="ghost" size="sm">
                  <ArrowLeft className="mr-2 h-4 w-4" />
                  Voltar ao início
                </Button>
              </Link>
              
              <Badge className={getStatusColor(event.status)}>
                {event.status}
              </Badge>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="max-w-7xl mx-auto px-4 py-8">
          <div className="max-w-6xl mx-auto">
            {/* Event Header */}
            <Card className="mb-8">
              <CardHeader className="text-white" style={{ background: 'var(--public-hero-gradient)' }}>
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <Badge variant="outline" className={`mb-3 ${getEventTypeColor(event.category)}`}>
                      <div className={`w-2 h-2 rounded-full mr-2 ${getEventTypeDot(event.category)}`}></div>
                      {event.category}
                    </Badge>
                    <CardTitle className="text-3xl font-bold mb-4">
                      {event.title}
                    </CardTitle>
                  </div>
                </div>
              </CardHeader>
              
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
                  <div className="flex items-center space-x-3">
                    <div className="p-2 rounded-full" style={{backgroundColor: '#f0f4f0'}}>
                      <Calendar className="h-5 w-5" style={{color: '#48654e'}} />
                    </div>
                    <div>
                      <p className="text-sm text-gray-500">Data</p>
                      <p className="font-semibold">{formatEventDateSafe(event.eventDate)}</p>
                    </div>
                  </div>
                  
                  <div className="flex items-center space-x-3">
                    <div className="p-2 rounded-full" style={{backgroundColor: '#f0f4f0'}}>
                      <Clock className="h-5 w-5" style={{color: '#48654e'}} />
                    </div>
                    <div>
                      <p className="text-sm text-gray-500">Horário</p>
                      <p className="font-semibold">{event.eventTime}</p>
                    </div>
                  </div>
                  
                  <div className="flex items-center space-x-3">
                    <div className="p-2 rounded-full" style={{backgroundColor: '#f0f4f0'}}>
                      <MapPin className="h-5 w-5" style={{color: '#48654e'}} />
                    </div>
                    <div>
                      <p className="text-sm text-gray-500">Local</p>
                      <p className="font-semibold">{event.location}</p>
                      {event.mapUrl && (
                        <a 
                          href={event.mapUrl} 
                          target="_blank" 
                          rel="noopener noreferrer"
                          className="text-sm text-blue-600 hover:text-blue-800 flex items-center mt-1"
                        >
                          Ver no mapa <ExternalLink className="ml-1 h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </div>
                </div>

                <Separator className="my-6" />

                {/* Description */}
                {event.description && (
                  <div className="mb-6">
          <h3 className="text-lg font-semibold mb-3" style={{color: '#48654e'}}>
                      Descrição
            </h3>
            <div className="prose max-w-none">
             <p className="text-gray-700 leading-relaxed whitespace-pre-wrap">
                        {event.description}
                      </p>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Video and Gallery Section - Separate Cards */}
            {event.videoUrl ? (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
                {/* Video Card - Left */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg" style={{color: '#48654e'}}>
                      Vídeo da Sessão
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div 
                      className="aspect-video rounded-lg overflow-hidden relative cursor-pointer group"
                      style={{
                        background: 'linear-gradient(135deg, #48654e 0%, #7FA653 100%)'
                      }}
                      onClick={() => window.open(event.videoUrl, '_blank')}
                    >
                      {/* Background overlay */}
                      <div className="absolute inset-0 bg-black bg-opacity-20"></div>
                      
                      {/* Content */}
                      <div className="relative z-10 flex flex-col items-center justify-center h-full text-white p-6">
                        {/* Brasão Municipal de Urânia */}
                        <div className="mb-3">
                          <div className="w-16 h-16 bg-white bg-opacity-90 rounded-full flex items-center justify-center">
                            <img
                              src={logoPath}
                              alt="Brasão Municipal de Urânia"
                              className="h-10 w-10 object-contain"
                            />
                          </div>
                        </div>
                        
                        {/* Play button */}
                        <div className="mb-4">
                          <div className="w-16 h-16 bg-red-600 rounded-full flex items-center justify-center group-hover:scale-110 transition-transform duration-300 shadow-lg">
                            <svg className="w-8 h-8 text-white ml-1" fill="currentColor" viewBox="0 0 24 24">
                              <path d="M8 5v14l11-7z"/>
                            </svg>
                          </div>
                        </div>
                        
                        {/* Session info */}
                        <div className="text-center">
                          <div className="bg-black bg-opacity-60 px-4 py-2 rounded-lg mb-2">
                            <p className="text-sm font-medium uppercase tracking-wider">
                              SESSÃO ORDINÁRIA
                            </p>
                            <p className="text-lg font-bold">
                              CÂMARA MUNICIPAL DE JAÍBA
                            </p>
                          </div>
                          <p className="text-sm opacity-90">
                            {formatEventDateSafe(event.eventDate)}
                          </p>
                        </div>
                      </div>
                    </div>
                    
                    {/* Event title below video */}
                    <div className="mt-3 text-center">
                      <h4 className="font-semibold text-gray-800">
                        {event.category} #{event.eventNumber} - {formatEventDateSafe(event.eventDate)}
                      </h4>
                      <p className="text-sm text-gray-600 mt-1">
                        {event.description}
                      </p>
                    </div>
                  </CardContent>
                </Card>

                {/* Gallery Card - Right */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg" style={{color: '#48654e'}}>
                      Galeria de Imagens
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {loadingImages ? (
                      <div className="flex items-center justify-center h-48">
                        <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
                      </div>
                    ) : eventImages.length > 0 ? (
                      <div className="grid grid-cols-2 gap-3 mb-4">
                        {eventImages.slice(0, 4).map((image: any, index: number) => (
                          <div 
                            key={image.id}
                            className="aspect-square bg-gray-100 rounded-lg overflow-hidden group cursor-pointer relative"
                            onClick={() => handleImageClick(image, index)}
                          >
                            <img 
                              src={image.imageData} 
                              alt={image.caption || `Imagem ${index + 1}`}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            />
                            {image.caption && (
                              <div className="absolute bottom-0 left-0 right-0 bg-black bg-opacity-70 text-white p-2">
                                <p className="text-xs truncate">{image.caption}</p>
                              </div>
                            )}
                          </div>
                        ))}
                        {eventImages.length > 4 && (
                          <div className="aspect-square bg-gray-100 rounded-lg overflow-hidden group cursor-pointer relative">
                            <img 
                              src={eventImages[4].imageData} 
                              alt="Mais imagens"
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            />
                            <div className="absolute inset-0 bg-black bg-opacity-60 flex items-center justify-center">
                              <div className="text-white text-center">
                                <span className="text-2xl font-bold">+{eventImages.length - 4}</span>
                                <p className="text-xs mt-1">mais imagens</p>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="flex flex-col items-center justify-center h-48 text-gray-500">
                        <ImageIcon className="h-12 w-12 mb-3" />
                        <p className="text-sm">Nenhuma imagem disponível</p>
                        <p className="text-xs">As imagens do evento aparecerão aqui</p>
                      </div>
                    )}
                    
                    {/* Gallery description */}
                    <div className="p-3 bg-gray-50 rounded-lg">
                      <p className="text-sm text-gray-600">
                        {eventImages.length > 0 
                          ? `${eventImages.length} imagens da sessão capturadas durante o evento. Clique nas imagens para ampliar e visualizar os detalhes da sessão legislativa.`
                          : 'Imagens da sessão capturadas durante o evento. Clique nas imagens para ampliar e visualizar os detalhes da sessão legislativa.'
                        }
                      </p>
                    </div>
                  </CardContent>
                </Card>
              </div>
            ) : (
              /* Gallery Card - Full Width when no video */
              eventImages.length > 0 && (
                <Card className="mb-8">
                  <CardHeader>
                    <CardTitle className="text-lg" style={{color: '#48654e'}}>
                      Galeria de Imagens
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 mb-4">
                      {eventImages.map((image: any, index: number) => (
                        <div 
                          key={image.id}
                          className="aspect-square bg-gray-100 rounded-lg overflow-hidden group cursor-pointer relative"
                          onClick={() => handleImageClick(image, index)}
                        >
                          <img 
                            src={image.imageData} 
                            alt={image.caption || `Imagem ${index + 1}`}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                          {image.caption && (
                            <div className="absolute bottom-0 left-0 right-0 bg-black bg-opacity-70 text-white p-2">
                              <p className="text-xs truncate">{image.caption}</p>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                    
                    {/* Gallery description */}
                    <div className="p-3 bg-gray-50 rounded-lg">
                      <p className="text-sm text-gray-600">
                        {eventImages.length} imagens da sessão capturadas durante o evento. Clique nas imagens para ampliar e visualizar os detalhes da sessão legislativa.
                      </p>
                    </div>
                  </CardContent>
                </Card>
              )
            )}



            {publicAgenda && (
              <Card id="pauta" className="mb-8 scroll-mt-6">
                <CardHeader className="border-b bg-white">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <CardTitle className="text-xl text-[#48654e]">Pauta da sessão</CardTitle>
                      <p className="mt-1 text-sm text-gray-600">
                        Conteúdo organizado por seções e matérias da versão atual.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge className={
                        publicAgenda.cancelled
                          ? 'border-rose-200 bg-rose-50 text-rose-800'
                          : 'border-blue-200 bg-blue-50 text-blue-800'
                      }>
                        {publicAgenda.cancelled ? 'Pauta cancelada' : sessionAgendaStatusLabels[publicAgenda.status as keyof typeof sessionAgendaStatusLabels] ?? publicAgenda.statusLabel}
                      </Badge>
                      {publicAgenda.retified && (
                        <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-900">
                          Versão retificada
                        </Badge>
                      )}
                      {publicAgenda.publishedDocument?.downloadUrl && (
                        <a
                          href={publicAgenda.publishedDocument.downloadUrl}
                          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-md bg-[#48654e] px-4 py-2 text-sm font-medium text-white hover:bg-[#3b5341] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#48654e] focus-visible:ring-offset-2"
                        >
                          <FileDown className="h-4 w-4" aria-hidden="true" />
                          Baixar PDF oficial
                        </a>
                      )}
                    </div>
                  </div>
                  {publicAgenda.cancelled && (
                    <div role="status" className="mt-4 rounded-md border border-rose-200 bg-rose-50 p-3 text-sm leading-6 text-rose-900">
                      Esta pauta foi cancelada. O conteúdo e o PDF permanecem disponíveis para consulta como registro da versão suspensa.
                    </div>
                  )}
                  {publicAgenda.retified && !publicAgenda.cancelled && (
                    <div role="status" className="mt-4 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm leading-6 text-amber-950">
                      Esta é a versão retificada vigente. O PDF para download corresponde à versão atual da pauta.
                    </div>
                  )}
                  {publicAgenda.publishedDocument?.fileName && (
                    <p className="mt-3 text-xs text-gray-500">
                      PDF oficial: {publicAgenda.publishedDocument.fileName}
                      {publicAgenda.publishedDocument.status && ` · Situação do documento: ${publicAgenda.publishedDocument.status}`}
                    </p>
                  )}
                </CardHeader>
                <CardContent className="space-y-6 p-4 sm:p-6">
                  {publicAgenda.sections.length === 0 ? (
                    <p className="py-4 text-sm text-gray-600">A versão publicada não possui seções cadastradas.</p>
                  ) : publicAgenda.sections.map((section: any, sectionIndex: number) => (
                    <section key={section.id} aria-labelledby={`agenda-section-${section.id}`}>
                      <h3 id={`agenda-section-${section.id}`} className="mb-3 border-b pb-2 text-lg font-semibold text-[#48654e]">
                        {sectionIndex + 1}. {section.title}
                      </h3>
                      {section.items.length === 0 ? (
                        <p className="py-2 text-sm text-gray-500">Nenhuma matéria nesta seção.</p>
                      ) : (
                        <ol className="space-y-3">
                          {section.items.map((item: any, itemIndex: number) => {
                            const itemTitle = item.kind === 'avulso'
                              ? item.title
                              : item.kind === 'activity'
                                ? `${item.activity?.activityType ?? 'Matéria legislativa'}${item.activity?.activityNumber ? ` nº ${item.activity.activityNumber}` : ''}`
                                : `${item.document?.documentType ?? 'Documento'}${item.document?.documentNumber ? ` nº ${item.document.documentNumber}` : ''}`;
                            const appreciationLabels: Record<string, string> = {
                              leitura: 'Leitura',
                              discussao: 'Discussão',
                              votacao: 'Votação',
                            };
                            return (
                              <li key={item.id} className="rounded-lg border border-gray-200 bg-gray-50/70 p-4">
                                <article aria-labelledby={`agenda-item-${item.id}`}>
                                  <div className="flex items-start gap-3">
                                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#eaf0eb] text-sm font-semibold text-[#48654e]">
                                      {itemIndex + 1}
                                    </span>
                                    <div className="min-w-0 flex-1">
                                      <h4 id={`agenda-item-${item.id}`} className="font-semibold text-gray-900">{itemTitle}</h4>
                                      <div className="mt-2 flex flex-wrap gap-2 text-xs">
                                        <Badge variant="outline">{appreciationLabels[item.appreciationType] ?? item.appreciationType}</Badge>
                                        {item.turn && <Badge variant="outline">{item.turn}</Badge>}
                                        {item.quorumRule && <Badge variant="outline">Quórum: {item.quorumRule}</Badge>}
                                      </div>
                                      {item.author && <p className="mt-3 text-sm text-gray-700"><span className="font-medium">Autor:</span> {item.author}</p>}
                                      {item.ementa && <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-gray-700"><span className="font-medium">Ementa:</span> {item.ementa}</p>}
                                      {item.activity?.description && item.activity.description !== item.ementa && (
                                        <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-gray-700"><span className="font-medium">Descrição da matéria:</span> {item.activity.description}</p>
                                      )}
                                      {item.document?.description && (
                                        <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-gray-700"><span className="font-medium">Descrição do documento:</span> {item.document.description}</p>
                                      )}
                                      {item.document?.documentDate && (
                                        <p className="mt-2 text-xs text-gray-500">Data do documento: {formatEventDateSafe(item.document.documentDate)}</p>
                                      )}
                                      {item.legalBasis && <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-gray-700"><span className="font-medium">Fundamento indicado:</span> {item.legalBasis}</p>}
                                    </div>
                                  </div>
                                </article>
                              </li>
                            );
                          })}
                        </ol>
                      )}
                    </section>
                  ))}
                </CardContent>
              </Card>
            )}
            {publicAgendaError && (
              <div role="alert" className="mb-8 rounded-md border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                Não foi possível carregar a pauta agora. Tente atualizar a página.
              </div>
            )}

            {/* Detailed Information Tabs */}
            <Card>
              <CardContent className="p-0">
                <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                  <TabsList className="grid w-full grid-cols-6 bg-gray-50 border-b rounded-none">
                    <TabsTrigger value="overview" className="flex items-center gap-2">
                      <FileText className="h-4 w-4" />
                      Visão Geral
                    </TabsTrigger>
                    <TabsTrigger value="activities" className="flex items-center gap-2">
                      <Activity className="h-4 w-4" />
                      Atividades
                    </TabsTrigger>
                    <TabsTrigger value="voting" className="flex items-center gap-2">
                      <Vote className="h-4 w-4" />
                      Votações
                    </TabsTrigger>
                    <TabsTrigger value="documents" className="flex items-center gap-2">
                      <FileText className="h-4 w-4" />
                      Documentos
                    </TabsTrigger>
                    <TabsTrigger value="attendance" className="flex items-center gap-2">
                      <Users className="h-4 w-4" />
                      Lista de Presença
                    </TabsTrigger>
                    <TabsTrigger value="timeline" className="flex items-center gap-2">
                      <GitCommit className="h-4 w-4" />
                      Linha do Tempo
                    </TabsTrigger>
                  </TabsList>

                  <TabsContent value="overview" className="p-6">
                    <div className="space-y-6">
                      <div>
                        <h3 className="text-lg font-semibold mb-4" style={{color: '#48654e'}}>
                          Informações do Evento
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                          <div>
                            <span className="font-medium text-gray-500">Número do Evento:</span>
                            <span className="ml-2">#{event.eventNumber}</span>
                          </div>
                          <div>
                            <span className="font-medium text-gray-500">Categoria:</span>
                            <span className="ml-2">{event.category}</span>
                          </div>
                          <div>
                            <span className="font-medium text-gray-500">Status:</span>
                            <Badge className={`ml-2 ${getStatusColor(event.status)}`}>
                              {event.status}
                            </Badge>
                          </div>
                          {legislature && (
                            <div>
                              <span className="font-medium text-gray-500">Legislatura:</span>
                              <span className="ml-2">{legislature.number}ª Legislatura</span>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-6 border-t">
                        <Card className="text-center">
                          <CardContent className="pt-6">
                            <Activity className="h-8 w-8 mx-auto mb-2" style={{color: '#48654e'}} />
                            <div className="text-2xl font-bold" style={{color: '#48654e'}}>
                              {activities.length}
                            </div>
                            <p className="text-sm text-gray-600">Atividades</p>
                          </CardContent>
                        </Card>
                        
                        <Card className="text-center">
                          <CardContent className="pt-6">
                            <Vote className="h-8 w-8 mx-auto mb-2" style={{color: '#48654e'}} />
                            <div className="text-2xl font-semibold" style={{color: '#48654e'}}>
                              {votingStats?.reduce((total, stat) => total + (stat.totalVotes || 0), 0) || 0}
                            </div>
                            <p className="text-sm text-gray-600">Votações</p>
                          </CardContent>
                        </Card>
                        
                        <Card className="text-center">
                          <CardContent className="pt-6">
                            <FileText className="h-8 w-8 mx-auto mb-2" style={{color: '#48654e'}} />
                            <div className="text-2xl font-bold" style={{color: '#48654e'}}>
                              {documents.length}
                            </div>
                            <p className="text-sm text-gray-600">Documentos</p>
                          </CardContent>
                        </Card>
                        
                        <Card className="text-center">
                          <CardContent className="pt-6">
                            <Users className="h-8 w-8 mx-auto mb-2" style={{color: '#48654e'}} />
                            <div className="text-2xl font-bold" style={{color: '#48654e'}}>
                              {attendance.length}
                            </div>
                            <p className="text-sm text-gray-600">Presenças</p>
                          </CardContent>
                        </Card>
                      </div>
                    </div>
                  </TabsContent>

                  <TabsContent value="activities" className="p-6">
                    <div className="space-y-4">
                      <h3 className="text-lg font-semibold" style={{color: '#48654e'}}>
                        Atividades Legislativas
                      </h3>
                      
                      {activities.length === 0 ? (
                        <div className="text-center py-8 text-gray-500">
                          <Activity className="h-12 w-12 mx-auto mb-4 opacity-50" />
                          <p>Nenhuma atividade legislativa cadastrada para este evento.</p>
                        </div>
                      ) : (
                        <ScrollArea className="h-96">
                          <div className="space-y-4">
                            {activities.map((activity: any) => (
                              <Card key={activity.id} className="border-l-4" style={{borderLeftColor: '#48654e'}}>
                                <CardContent className="pt-6">
                                  <div className="flex items-start justify-between gap-4">
                                    <div className="flex-1">
                                      <div className="flex items-center gap-2 mb-2">
                                        <Badge variant="outline">
                                          Atividade #{activity.activityNumber}
                                        </Badge>
                                      </div>
                                      <p className="text-gray-700 text-sm mb-3">{activity.description}</p>
                                      
                                      {activity.authors && activity.authors.length > 0 && (
                                        <div className="mb-2">
                                          <span className="text-sm text-gray-600">
                                            Autores: {activity.authors.map((author: any) => author.name).join(', ')}
                                          </span>
                                        </div>
                                      )}
                                      
                                      <p className="text-sm text-gray-600">
                                        Data: {format(new Date(activity.activityDate), "dd/MM/yyyy", { locale: ptBR })}
                                      </p>
                                    </div>

                                    {/* Botões de Ação Alinhados à Direita */}
                                    <div className="flex items-center gap-2">
                                      <Link href={`/atividades/${activity.id}`}>
                                        <Button 
                                          variant="outline" 
                                          size="icon"
                                          title="Ver Detalhes"
                                          data-testid={`button-view-activity-${activity.id}`}
                                        >
                                          <Eye className="w-4 h-4" />
                                        </Button>
                                      </Link>

                                      {activity.filePath && (
                                        <Button 
                                          variant="outline" 
                                          size="icon"
                                          title="Download PDF"
                                          onClick={async () => {
                                            try {
                                              const response = await fetch(`/api/public/files/activities/${activity.id}`);
                                              if (!response.ok) throw new Error('Erro ao baixar arquivo');
                                              
                                              const blob = await response.blob();
                                              const url = window.URL.createObjectURL(blob);
                                              const link = document.createElement('a');
                                              link.href = url;
                                              link.download = `atividade-${activity.activityNumber}.pdf`;
                                              document.body.appendChild(link);
                                              link.click();
                                              document.body.removeChild(link);
                                              window.URL.revokeObjectURL(url);
                                            } catch (error) {
                                              console.error('Erro ao baixar arquivo:', error);
                                            }
                                          }}
                                          data-testid={`button-download-activity-${activity.id}`}
                                        >
                                          <Download className="w-4 h-4" />
                                        </Button>
                                      )}
                                    </div>
                                  </div>
                                </CardContent>
                              </Card>
                            ))}
                          </div>
                        </ScrollArea>
                      )}
                    </div>
                  </TabsContent>

                  <TabsContent value="documents" className="p-6">
                    <div className="space-y-4">
                      <h3 className="text-lg font-semibold" style={{color: '#48654e'}}>
                        Documentos do Evento
                      </h3>
                      
                      {documents.length === 0 ? (
                        <div className="text-center py-8 text-gray-500">
                          <FileText className="h-12 w-12 mx-auto mb-4 opacity-50" />
                          <p>Nenhum documento disponível para este evento.</p>
                        </div>
                      ) : (
                        <ScrollArea className="h-96">
                          <div className="space-y-4">
                            {documents.map((document: any) => (
                              <Card key={document.id}>
                                <CardContent className="pt-6">
                                  <div className="flex items-start justify-between">
                                    <div className="flex-1">
                                      <div className="flex items-center gap-2 mb-2">
                                        <FileText className="h-4 w-4" style={{color: '#48654e'}} />
                                        <span className="font-semibold">{document.fileName || `Documento #${document.documentNumber}`}</span>
                                        <Badge className={
                                          document.status === 'Publicado' ? 'bg-green-100 text-green-800' :
                                          document.status === 'Rascunho' ? 'bg-yellow-100 text-yellow-800' :
                                          'bg-gray-100 text-gray-800'
                                        }>
                                          {document.status}
                                        </Badge>
                                      </div>
                                      
                                      {document.description && (
                                        <p className="text-gray-600 text-sm mb-3">{document.description}</p>
                                      )}
                                      
                                      <div className="flex items-center gap-4 text-xs text-gray-500">
                                        <span>Tipo: {document.documentType}</span>
                                        {document.documentDate && (
                                          <span>
                                            Data: {format(new Date(document.documentDate), "dd/MM/yyyy", { locale: ptBR })}
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                    
                                    <div className="flex gap-2">
                                      {document.filePath && (
                                        <>
                                          <Button 
                                            size="sm" 
                                            variant="outline"
                                            onClick={() => window.open(`/api/public/document-download/${document.id}?inline=true`, '_blank')}
                                            title="Visualizar documento"
                                          >
                                            <Eye className="h-4 w-4" />
                                          </Button>
                                          <Button 
                                            size="sm" 
                                            variant="outline"
                                            onClick={() => {
                                              const link = window.document.createElement('a');
                                              link.href = `/api/public/document-download/${document.id}`;
                                              link.download = document.fileName || `documento-${document.documentNumber}.pdf`;
                                              window.document.body.appendChild(link);
                                              link.click();
                                              window.document.body.removeChild(link);
                                            }}
                                            title="Baixar documento"
                                          >
                                            <Download className="h-4 w-4" />
                                          </Button>
                                        </>
                                      )}
                                    </div>
                                  </div>
                                </CardContent>
                              </Card>
                            ))}
                          </div>
                        </ScrollArea>
                      )}
                    </div>
                  </TabsContent>

                  <TabsContent value="voting" className="p-6">
                    <div className="space-y-4">
                      <h3 className="text-lg font-semibold" style={{color: '#48654e'}}>
                        Votações das Atividades Legislativas
                      </h3>
                      
                      {activities.length === 0 ? (
                        <div className="text-center py-8 text-gray-500">
                          <Vote className="h-12 w-12 mx-auto mb-4 opacity-50" />
                          <p>Nenhuma atividade disponível para votação neste evento.</p>
                        </div>
                      ) : (
                        <div className="space-y-4">
                          {loadingVotingStats ? (
                            <div className="text-center py-8">
                              <Loader2 className="h-8 w-8 animate-spin mx-auto mb-4" style={{color: '#48654e'}} />
                              <p className="text-gray-600">Carregando estatísticas de votação...</p>
                            </div>
                          ) : (
                            activities.map((activity: any) => {
                              const stats = votingStats?.find((s: any) => s.activityId === activity.id);
                              
                              return (
                                <Card key={activity.id} className="border-l-4" style={{borderLeftColor: '#48654e'}}>
                                  <CardContent className="pt-6">
                                    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                                      <div className="flex-1">
                                        <div className="flex items-center gap-2 mb-2">
                                          <Badge variant="outline" className="text-xs">
                                            {activity.activityType}
                                          </Badge>
                                          <span className="text-sm font-medium">#{activity.activityNumber}</span>
                                        </div>
                                        <h4 className="font-semibold text-lg mb-2">{activity.description}</h4>
                                        <div className="flex items-center gap-4 text-sm text-gray-600">
                                          <div className="flex items-center gap-1">
                                            <Calendar className="h-4 w-4" />
                                            {format(new Date(activity.activityDate), "dd/MM/yyyy")}
                                          </div>
                                          <div className="flex items-center gap-1">
                                            <Activity className="h-4 w-4" />
                                            {activity.situacao || 'Aguardando Análise'}
                                          </div>
                                        </div>
                                      </div>
                                      
                                      <div className="lg:w-80">
                                        {stats && stats.totalVotes > 0 ? (
                                          <div className="space-y-3">
                                            <div className="flex h-3 bg-gray-200 rounded-full overflow-hidden">
                                              {stats.approvePercentage > 0 && (
                                                <div 
                                                  className="bg-green-500 h-full transition-all duration-300"
                                                  style={{ width: `${stats.approvePercentage}%` }}
                                                />
                                              )}
                                              {stats.rejectPercentage > 0 && (
                                                <div 
                                                  className="bg-red-500 h-full transition-all duration-300"
                                                  style={{ width: `${stats.rejectPercentage}%` }}
                                                />
                                              )}
                                            </div>
                                            
                                            <div className="flex items-center justify-between text-sm">
                                              <div className="flex items-center gap-2">
                                                <div className="w-3 h-3 bg-green-500 rounded-full"></div>
                                                <span className="text-green-700 font-medium">
                                                  {stats.approveCount} Aprovações ({stats.approvePercentage}%)
                                                </span>
                                              </div>
                                              <div className="flex items-center gap-2">
                                                <div className="w-3 h-3 bg-red-500 rounded-full"></div>
                                                <span className="text-red-700 font-medium">
                                                  {stats.rejectCount} Rejeições ({stats.rejectPercentage}%)
                                                </span>
                                              </div>
                                            </div>
                                            
                                            <div className="text-center">
                                              <div className="inline-flex items-center gap-2 px-3 py-1 bg-gray-100 rounded-full text-sm">
                                                <Vote className="h-4 w-4 text-gray-600" />
                                                <span className="font-medium">Total: {stats.totalVotes} votos</span>
                                              </div>
                                            </div>

                                            <div className="grid grid-cols-1 gap-3 border-t pt-3 sm:grid-cols-2">
                                              <div className="rounded-lg border border-green-200 bg-green-50 p-3">
                                                <h5 className="mb-2 flex items-center gap-2 text-sm font-semibold text-green-800">
                                                  <CheckCircle className="h-4 w-4" />
                                                  A favor ({stats.approveVoters?.length || 0})
                                                </h5>
                                                {stats.approveVoters?.length ? (
                                                  <ul className="space-y-1">
                                                    {stats.approveVoters.map((name: string, index: number) => (
                                                      <li key={`${name}-${index}`} className="text-sm text-gray-700">{name}</li>
                                                    ))}
                                                  </ul>
                                                ) : <p className="text-sm text-gray-600">Nenhum voto a favor</p>}
                                              </div>
                                              <div className="rounded-lg border border-red-200 bg-red-50 p-3">
                                                <h5 className="mb-2 flex items-center gap-2 text-sm font-semibold text-red-800">
                                                  <XCircle className="h-4 w-4" />
                                                  Contra ({stats.rejectVoters?.length || 0})
                                                </h5>
                                                {stats.rejectVoters?.length ? (
                                                  <ul className="space-y-1">
                                                    {stats.rejectVoters.map((name: string, index: number) => (
                                                      <li key={`${name}-${index}`} className="text-sm text-gray-700">{name}</li>
                                                    ))}
                                                  </ul>
                                                ) : <p className="text-sm text-gray-600">Nenhum voto contra</p>}
                                              </div>
                                            </div>
                                          </div>
                                        ) : (
                                          <div className="text-center py-4">
                                            <div className="inline-flex items-center gap-2 px-4 py-2 bg-gray-50 rounded-lg text-sm text-gray-600">
                                              <Vote className="h-4 w-4" />
                                              <span>Nenhum voto registrado</span>
                                            </div>
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  </CardContent>
                                </Card>
                              );
                            })
                          )}
                        </div>
                      )}

                      <section className="space-y-4 border-t border-gray-200 pt-5" aria-labelledby="nominal-session-votes-title">
                        <div>
                          <h3 id="nominal-session-votes-title" className="text-lg font-semibold" style={{color: '#48654e'}}>
                            Votações nominais da sessão
                          </h3>
                          <p className="mt-1 text-sm text-gray-600">Resultados publicados após o encerramento de cada rodada.</p>
                        </div>
                        {loadingSessionVotingRounds ? (
                          <div className="flex items-center gap-2 text-sm text-gray-600">
                            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Carregando votos nominais…
                          </div>
                        ) : sessionVotingRounds.length ? (
                          sessionVotingRounds.map((round: any, roundIndex: number) => {
                            const inFavor = round.votes.filter((entry: any) => entry.position === 'A favor');
                            const against = round.votes.filter((entry: any) => entry.position === 'Contra');
                            return (
                              <Card key={`${round.itemTitle}-${round.sequence}-${roundIndex}`} className="border-l-4" style={{ borderLeftColor: '#48654e' }}>
                                <CardHeader className="pb-3">
                                  <CardTitle className="text-base">{round.itemTitle}</CardTitle>
                                  <p className="text-sm text-gray-600">Rodada {round.sequence} · {round.votes.length} voto(s)</p>
                                </CardHeader>
                                <CardContent className="grid gap-3 sm:grid-cols-2">
                                  <div className="rounded-lg border border-green-200 bg-green-50 p-3">
                                    <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold text-green-800">
                                      <CheckCircle className="h-4 w-4" aria-hidden="true" /> A favor ({inFavor.length})
                                    </h4>
                                    {inFavor.length ? (
                                      <ul className="space-y-1">{inFavor.map((entry: any, index: number) => (
                                        <li key={`${entry.name}-${index}`} className="text-sm text-gray-700">{entry.name}</li>
                                      ))}</ul>
                                    ) : <p className="text-sm text-gray-600">Nenhum voto a favor.</p>}
                                  </div>
                                  <div className="rounded-lg border border-red-200 bg-red-50 p-3">
                                    <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold text-red-800">
                                      <XCircle className="h-4 w-4" aria-hidden="true" /> Contra ({against.length})
                                    </h4>
                                    {against.length ? (
                                      <ul className="space-y-1">{against.map((entry: any, index: number) => (
                                        <li key={`${entry.name}-${index}`} className="text-sm text-gray-700">{entry.name}</li>
                                      ))}</ul>
                                    ) : <p className="text-sm text-gray-600">Nenhum voto contra.</p>}
                                  </div>
                                </CardContent>
                              </Card>
                            );
                          })
                        ) : (
                          <p className="rounded-lg bg-gray-50 p-4 text-sm text-gray-600">Não há rodadas nominais encerradas e publicadas para esta sessão.</p>
                        )}
                      </section>
                    </div>
                  </TabsContent>

                  <TabsContent value="attendance" className="p-6">
                    <div className="space-y-4">
                      <h3 className="text-lg font-semibold" style={{color: '#48654e'}}>
                        Lista de Presença
                      </h3>
                      
                      {attendance.length === 0 ? (
                        <div className="text-center py-8 text-gray-500">
                          <Users className="h-12 w-12 mx-auto mb-4 opacity-50" />
                          <p>Nenhum registro de presença disponível para este evento.</p>
                        </div>
                      ) : (
                        <ScrollArea className="h-96">
                          <div className="space-y-4">
                            {attendance.map((record: any) => (
                              <Card key={record.id}>
                                <CardContent className="pt-6">
                                  <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-3">
                                      <Avatar>
                                        <AvatarImage src={record.user?.profileImageUrl} />
                                        <AvatarFallback>
                                          {record.user?.name?.split(' ').map((n: string) => n[0]).join('') || 'U'}
                                        </AvatarFallback>
                                      </Avatar>
                                      
                                      <div>
                                        <h4 className="font-semibold">{record.user?.name || 'Usuário não identificado'}</h4>
                                        <p className="text-sm text-gray-500">{record.user?.role === 'councilor' ? 'Vereador(a)' : record.user?.role}</p>
                                        {record.notes && (
                                          <p className="text-xs text-gray-400 mt-1">{record.notes}</p>
                                        )}
                                      </div>
                                    </div>
                                    
                                    <div className="text-right">
                                      <Badge className={
                                        record.status === 'Presente' ? 'bg-green-100 text-green-800' :
                                        record.status === 'Ausente' ? 'bg-red-100 text-red-800' :
                                        record.status === 'Justificado' ? 'bg-yellow-100 text-yellow-800' :
                                        'bg-gray-100 text-gray-800'
                                      }>
                                        {record.status}
                                      </Badge>
                                      {record.registeredAt && (
                                        <p className="text-xs text-gray-500 mt-1">
                                          {format(new Date(record.registeredAt), "dd/MM/yyyy HH:mm", { locale: ptBR })}
                                        </p>
                                      )}
                                    </div>
                                  </div>
                                </CardContent>
                              </Card>
                            ))}
                          </div>
                        </ScrollArea>
                      )}
                    </div>
                  </TabsContent>

                  <TabsContent value="timeline" className="p-6">
                    <div className="space-y-4">
                      <h3 className="text-lg font-semibold" style={{color: '#48654e'}}>
                        Linha do Tempo do Evento
                      </h3>
                      
                      <div className="relative">
                        {/* Timeline line */}
                        <div className="absolute left-6 top-0 bottom-0 w-0.5 bg-gray-200"></div>
                        
                        <div className="space-y-6">
                          {/* Event creation */}
                          <div className="relative flex items-start">
                            <div className="absolute left-4 w-4 h-4 rounded-full" style={{backgroundColor: '#48654e'}}></div>
                            <div className="ml-12">
                              <div className="flex items-center gap-2 mb-1">
                                <ClockIcon className="h-4 w-4 text-gray-500" />
                                <span className="text-sm font-medium">Evento Criado</span>
                              </div>
                              <p className="text-sm text-gray-600">
                                {event.createdAt && format(new Date(event.createdAt), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
                              </p>
                            </div>
                          </div>

                          {/* Activities timeline */}
                          {activities.map((activity: any, index: number) => (
                            <div key={activity.id} className="relative flex items-start">
                              <div className="absolute left-4 w-4 h-4 rounded-full bg-blue-500"></div>
                              <div className="ml-12">
                                <div className="flex items-center gap-2 mb-1">
                                  <Activity className="h-4 w-4 text-blue-500" />
                                  <span className="text-sm font-medium">Atividade #{activity.activityNumber}</span>
                                  <Badge variant="outline" className="text-xs">
                                    {activity.status}
                                  </Badge>
                                </div>
                                <p className="text-sm text-gray-600">{activity.title}</p>
                                <p className="text-xs text-gray-500">
                                  {format(new Date(activity.activityDate), "dd/MM/yyyy", { locale: ptBR })}
                                </p>
                              </div>
                            </div>
                          ))}

                          {/* Documents timeline */}
                          {documents.map((document: any) => (
                            <div key={document.id} className="relative flex items-start">
                              <div className="absolute left-4 w-4 h-4 rounded-full bg-purple-500"></div>
                              <div className="ml-12">
                                <div className="flex items-center gap-2 mb-1">
                                  <FileText className="h-4 w-4 text-purple-500" />
                                  <span className="text-sm font-medium">
                                    {document.fileName || `Documento #${document.documentNumber}`}
                                  </span>
                                  <Badge variant="outline" className="text-xs">
                                    {document.status}
                                  </Badge>
                                </div>
                                <p className="text-sm text-gray-600">{document.documentType}</p>
                                {document.documentDate && (
                                  <p className="text-xs text-gray-500">
                                    {format(new Date(document.documentDate), "dd/MM/yyyy", { locale: ptBR })}
                                  </p>
                                )}
                              </div>
                            </div>
                          ))}

                          {/* Event date */}
                          <div className="relative flex items-start">
                            <div className="absolute left-4 w-4 h-4 rounded-full bg-green-500"></div>
                            <div className="ml-12">
                              <div className="flex items-center gap-2 mb-1">
                                <Calendar className="h-4 w-4 text-green-500" />
                                <span className="text-sm font-medium">Data do Evento</span>
                              </div>
                              <p className="text-sm text-gray-600">
                                {formatEventDateSafe(event.eventDate)} às {event.eventTime}
                              </p>
                              <p className="text-xs text-gray-500">{event.location}</p>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </TabsContent>
                </Tabs>
              </CardContent>
            </Card>

            {/* Action Buttons */}
            <div className="mt-8 flex flex-col sm:flex-row gap-3 justify-center">
              <Link href="/sessoes">
                <Button variant="outline">
                  Ver todas as sessões
                </Button>
              </Link>
              
              <Link href="/">
                <Button style={{backgroundColor: '#48654e'}} className="text-white">
                  Voltar ao início
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Image Modal */}
      <Dialog open={imageDialogOpen} onOpenChange={setImageDialogOpen}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle className="flex items-center justify-between">
              <span>{selectedImage?.caption || 'Imagem do Evento'}</span>
              {eventImages.length > 1 && (
                <div className="flex items-center gap-2 text-sm text-gray-500">
                  <span>{currentImageIndex + 1} de {eventImages.length}</span>
                </div>
              )}
            </DialogTitle>
          </DialogHeader>
          <div className="relative">
            {selectedImage && (
              <>
                <img 
                  src={selectedImage.imageData} 
                  alt={selectedImage.caption || 'Imagem do evento'}
                  className="w-full h-auto max-h-[70vh] object-contain rounded-lg"
                />
                
                {/* Navigation buttons */}
                {eventImages.length > 1 && (
                  <>
                    <button
                      onClick={prevImage}
                      className="absolute left-4 top-1/2 transform -translate-y-1/2 bg-black bg-opacity-50 hover:bg-opacity-70 text-white p-2 rounded-full transition-all duration-200"
                    >
                      <ChevronLeft className="h-6 w-6" />
                    </button>
                    
                    <button
                      onClick={nextImage}
                      className="absolute right-4 top-1/2 transform -translate-y-1/2 bg-black bg-opacity-50 hover:bg-opacity-70 text-white p-2 rounded-full transition-all duration-200"
                    >
                      <ChevronRight className="h-6 w-6" />
                    </button>
                  </>
                )}
              </>
            )}
            
            {selectedImage?.caption && (
              <div className="mt-4 p-4 bg-gray-50 rounded-lg">
                <p className="text-sm text-gray-700">{selectedImage.caption}</p>
              </div>
            )}
            
            {/* Keyboard navigation hint */}
            {eventImages.length > 1 && (
              <div className="mt-2 text-center text-xs text-gray-500">
                Use as setas do teclado (← →) para navegar entre as imagens
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}