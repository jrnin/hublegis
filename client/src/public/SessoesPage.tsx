import React, { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Helmet } from 'react-helmet';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { formatDateSimpleSafe } from "@/lib/dateUtils";
import { 
  Calendar, 
  Clock, 
  MapPin, 
  Filter,
  Search,
  Eye,
  FileText,
  Loader2,
  AlertCircle,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Link } from 'wouter';

interface Event {
  id: number;
  title: string;
  date: string;
  time: string;
  location: string;
  type: string;
  status: string;
  description: string;
  eventNumber: number;
  legislatureId?: number;
  mapUrl?: string;
  eventDate: string;
  eventTime: string;
  category: string;
}

export default function SessoesPage() {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedType, setSelectedType] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedLegislature, setSelectedLegislature] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  
  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(5);

  // Fetch all events
  const { data: allEvents = [], isLoading: eventsLoading, error: eventsError } = useQuery({
    queryKey: ['/api/public/events/all'],
    queryFn: async () => {
      const response = await fetch('/api/public/events/all');
      if (!response.ok) {
        throw new Error('Erro ao carregar eventos');
      }
      return response.json();
    },
    refetchInterval: 30000 // Refresh every 30 seconds
  });

  const { data: publicAgendas = [] } = useQuery({
    queryKey: ['/api/public/session-agendas'],
    queryFn: async () => {
      const response = await fetch('/api/public/session-agendas');
      if (!response.ok) throw new Error('Não foi possível carregar as pautas publicadas.');
      return response.json();
    }
  });
  const agendasByEventId = useMemo(
    () => new Map<number, any>(publicAgendas.map((agenda: any) => [Number(agenda.eventId), agenda])),
    [publicAgendas],
  );

  // Fetch legislatures for filter
  const { data: legislatures = [] } = useQuery({
    queryKey: ['/api/public/legislatures'],
    queryFn: async () => {
      const response = await fetch('/api/public/legislatures');
      if (!response.ok) {
        throw new Error('Erro ao carregar legislaturas');
      }
      return response.json();
    }
  });

  // Filter events based on search criteria
  const filteredEvents = useMemo(() => {
    return allEvents.filter((event: Event) => {
      const matchesSearch = searchTerm === '' || 
        event.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        event.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
        event.location.toLowerCase().includes(searchTerm.toLowerCase());

      const matchesType = selectedType === '' || selectedType === 'all' || event.category === selectedType;
      const matchesStatus = selectedStatus === '' || selectedStatus === 'all' || event.status === selectedStatus;
      const matchesLegislature = selectedLegislature === '' || selectedLegislature === 'all' || 
        event.legislatureId?.toString() === selectedLegislature;

      const eventDate = new Date(event.eventDate);
      const matchesStartDate = startDate === '' || eventDate >= new Date(startDate);
      const matchesEndDate = endDate === '' || eventDate <= new Date(endDate);

      return matchesSearch && matchesType && matchesStatus && 
             matchesLegislature && matchesStartDate && matchesEndDate;
    });
  }, [allEvents, searchTerm, selectedType, selectedStatus, selectedLegislature, startDate, endDate]);

  // Pagination logic
  const totalPages = Math.ceil(filteredEvents.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const currentEvents = filteredEvents.slice(startIndex, endIndex);

  // Reset pagination when filters change
  React.useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, selectedType, selectedStatus, selectedLegislature, startDate, endDate]);

  // Get unique event types for filter
  const eventTypes = useMemo(() => {
    const types = Array.from(new Set<string>(allEvents
      .map((event: Event) => event.category)
      .filter((value: unknown): value is string => typeof value === 'string')));
    return types.filter(Boolean);
  }, [allEvents]);

  // Get unique statuses for filter
  const eventStatuses = useMemo(() => {
    const statuses = Array.from(new Set<string>(allEvents
      .map((event: Event) => event.status)
      .filter((value: unknown): value is string => typeof value === 'string')));
    return statuses.filter(Boolean);
  }, [allEvents]);

  const formatEventDate = (dateString: string) => {
    try {
      // Parse the date string and handle timezone correctly
      const date = new Date(dateString + 'T12:00:00'); // Add time to avoid UTC conversion issues
      return format(date, "dd 'de' MMMM 'de' yyyy", { locale: ptBR });
    } catch (error) {
      return dateString;
    }
  };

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

  const clearFilters = () => {
    setSearchTerm('');
    setSelectedType('all');
    setSelectedStatus('all');
    setSelectedLegislature('all');
    setStartDate('');
    setEndDate('');
    setCurrentPage(1);
  };

  // Pagination controls
  const goToPage = (page: number) => {
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const goToPrevious = () => {
    if (currentPage > 1) {
      goToPage(currentPage - 1);
    }
  };

  const goToNext = () => {
    if (currentPage < totalPages) {
      goToPage(currentPage + 1);
    }
  };

  // Debug logging
  console.log('SessoesPage render:', { 
    eventsLoading, 
    eventsError, 
    allEventsCount: allEvents.length,
    filteredEventsCount: filteredEvents.length
  });

  if (eventsLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="h-12 w-12 animate-spin mx-auto mb-4" style={{color: '#48654e'}} />
          <p className="text-gray-600">Carregando sessões...</p>
        </div>
      </div>
    );
  }

  if (eventsError) {
    console.error('Events error:', eventsError);
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center max-w-md mx-auto p-6">
          <AlertCircle className="h-16 w-16 text-red-500 mx-auto mb-4" />
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Erro ao carregar sessões</h1>
          <p className="text-gray-600">Não foi possível carregar as sessões. Tente novamente mais tarde.</p>
          <p className="text-xs text-gray-500 mt-2">Erro: {eventsError.message}</p>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="min-h-screen bg-gray-50">
        <Helmet>
          <title>Sessões Públicas | Sistema Legislativo</title>
          <meta name="description" content="Consulte sessões e eventos legislativos da Câmara Municipal com filtros por data, tipo e situação." />
        </Helmet>

        <section className="py-16 text-white" style={{ background: 'var(--public-hero-gradient)' }}>
          <div className="mx-auto max-w-7xl px-4">
            <div className="flex items-center justify-between gap-8">
              <div>
                <h1 className="mb-4 text-4xl font-bold">Sessões Públicas</h1>
                <p className="max-w-2xl text-xl text-white/90">
                  Acompanhe as sessões e reuniões da Câmara Municipal. Consulte datas,
                  horários, locais e informações dos eventos legislativos.
                </p>
              </div>
              <div className="hidden lg:block" aria-hidden="true">
                <div className="flex h-32 w-32 items-center justify-center rounded-full bg-white/20">
                  <Calendar size={64} className="text-white" />
                </div>
              </div>
            </div>
          </div>
        </section>

        <main className="mx-auto max-w-7xl px-4 py-8">
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
            <Card className="lg:sticky lg:top-6">
              <CardHeader className="p-4 pb-2">
                <CardTitle className="flex items-center gap-2 text-base" style={{ color: '#48654e' }}>
                  <Filter className="h-4 w-4" />
                  Filtros
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 p-4 pt-2">
                <div className="space-y-2">
                  <Label htmlFor="search">Buscar sessões</Label>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                    <Input id="search" placeholder="Nome ou descrição..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="pl-9" />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="type">Tipo de evento</Label>
                  <Select value={selectedType} onValueChange={setSelectedType}>
                    <SelectTrigger id="type"><SelectValue placeholder="Todos os tipos" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todos os tipos</SelectItem>
                      {eventTypes.filter(type => type && type.trim()).map(type => <SelectItem key={type} value={type}>{type}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="status">Situação</Label>
                  <Select value={selectedStatus} onValueChange={setSelectedStatus}>
                    <SelectTrigger id="status"><SelectValue placeholder="Todas as situações" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todas as situações</SelectItem>
                      {eventStatuses.filter(status => status && status.trim()).map(status => <SelectItem key={status} value={status}>{status}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="legislature">Legislatura</Label>
                  <Select value={selectedLegislature} onValueChange={setSelectedLegislature}>
                    <SelectTrigger id="legislature"><SelectValue placeholder="Todas as legislaturas" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todas as legislaturas</SelectItem>
                      {legislatures.map((leg: any) => (
                        <SelectItem key={leg.id} value={leg.id.toString()}>
                          Legislatura {leg.number} ({leg.startDate?.slice(0, 4)} - {leg.endDate?.slice(0, 4)})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="startDate">Data inicial</Label>
                  <Input id="startDate" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="endDate">Data final</Label>
                  <Input id="endDate" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
                </div>
                {(searchTerm || selectedType !== 'all' || selectedStatus !== 'all' || selectedLegislature !== 'all' || startDate || endDate) && (
                  <Button variant="outline" onClick={clearFilters} className="w-full" size="sm">Limpar filtros</Button>
                )}
              </CardContent>
            </Card>

            <section className="min-w-0" aria-label="Resultados das sessões">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-gray-600">
                  {filteredEvents.length} sessão(ões) encontrada(s)
                  {filteredEvents.length > 0 && <span className="ml-2 text-gray-500">· Página {currentPage} de {totalPages}</span>}
                </p>
                <div className="flex items-center gap-2">
                  <Label htmlFor="sessions-page-size" className="text-sm text-gray-600">Por página</Label>
                  <Select value={itemsPerPage.toString()} onValueChange={(value) => { setItemsPerPage(Number(value)); setCurrentPage(1); }}>
                    <SelectTrigger id="sessions-page-size" className="w-20"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="5">5</SelectItem><SelectItem value="10">10</SelectItem>
                      <SelectItem value="20">20</SelectItem><SelectItem value="50">50</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-3">
            {filteredEvents.length === 0 ? (
              <Card>
                <CardContent className="text-center py-12">
                  <Calendar className="h-16 w-16 text-gray-300 mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-gray-600 mb-2">
                    Nenhuma sessão encontrada
                  </h3>
                  <p className="text-gray-500">
                    {allEvents.length === 0 
                      ? 'Ainda não há sessões cadastradas no sistema.'
                      : 'Ajuste os filtros para encontrar as sessões desejadas.'
                    }
                  </p>
                </CardContent>
              </Card>
            ) : (
              currentEvents.map((event: Event) => {
                const agenda = agendasByEventId.get(event.id);
                return (
                  <Card key={event.id} className="transition-shadow hover:shadow-md">
                  <CardHeader className="p-4 pb-2">
                    <div className="flex justify-between items-start">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1.5">
                          <Badge variant="outline" className={getEventTypeColor(event.category)}>
                            <div className={`w-2 h-2 rounded-full mr-2 ${getEventTypeDot(event.category)}`}></div>
                            {event.category}
                          </Badge>
                          <Badge className={getStatusColor(event.status)}>
                            {event.status}
                          </Badge>
                          {agenda && (
                            <Badge className={
                              agenda.status === 'cancelada'
                                ? 'border-rose-200 bg-rose-50 text-rose-800'
                                : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            }>
                              {agenda.status === 'cancelada' ? 'Pauta cancelada' : agenda.retified ? 'Pauta retificada' : 'Pauta publicada'}
                            </Badge>
                          )}
                        </div>
                        <CardTitle className="text-lg mb-1" style={{color: '#48654e'}}>
                          {event.title}
                        </CardTitle>
                      </div>
                      <div className="text-right text-sm text-gray-500">
                        Sessão #{event.eventNumber}
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="px-4 pb-4 pt-1">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-3">
                      <div className="flex items-center space-x-3">
                        <div className="p-1.5 rounded-full" style={{backgroundColor: '#f0f4f0'}}>
                          <Calendar className="h-3.5 w-3.5" style={{color: '#48654e'}} />
                        </div>
                        <div>
                          <p className="text-xs text-gray-500">Data</p>
                          <p className="text-sm font-medium">{formatDateSimpleSafe(event.eventDate)}</p>
                        </div>
                      </div>

                      <div className="flex items-center space-x-3">
                        <div className="p-1.5 rounded-full" style={{backgroundColor: '#f0f4f0'}}>
                          <Clock className="h-3.5 w-3.5" style={{color: '#48654e'}} />
                        </div>
                        <div>
                          <p className="text-xs text-gray-500">Horário</p>
                          <p className="text-sm font-medium">{event.time}</p>
                        </div>
                      </div>

                      <div className="flex items-center space-x-3">
                        <div className="p-1.5 rounded-full" style={{backgroundColor: '#f0f4f0'}}>
                          <MapPin className="h-3.5 w-3.5" style={{color: '#48654e'}} />
                        </div>
                        <div>
                          <p className="text-xs text-gray-500">Local</p>
                          <p className="text-sm font-medium">{event.location}</p>
                        </div>
                      </div>
                    </div>

                    {event.description && (
                      <>
                        <Separator className="my-3" />
                        <div className="mb-2">
                          <p className="text-sm text-gray-700 line-clamp-2">
                            {event.description}
                          </p>
                        </div>
                      </>
                    )}

                    <div className="flex flex-col sm:flex-row gap-2 pt-2">
                      <Link href={`/eventos/${event.id}`}>
                        <Button variant="outline" size="sm" className="flex items-center gap-2">
                          <Eye className="h-4 w-4" />
                          Ver Detalhes
                        </Button>
                      </Link>
                      {agenda && (
                        <Link href={`/eventos/${event.id}#pauta`}>
                          <Button variant="outline" size="sm" className="flex items-center gap-2">
                            <FileText className="h-4 w-4" />
                            Ver pauta
                          </Button>
                        </Link>
                      )}
                    </div>
                  </CardContent>
                </Card>
                );
              })
            )}
          </div>

          {/* Pagination Controls */}
          {filteredEvents.length > itemsPerPage && (
            <Card className="mt-6">
              <CardContent className="py-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={goToPrevious}
                      disabled={currentPage === 1}
                    >
                      <ChevronLeft className="h-4 w-4 mr-1" />
                      Anterior
                    </Button>
                  </div>

                  <div className="flex items-center gap-1">
                    {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                      let page;
                      
                      if (totalPages <= 5) {
                        // Show all pages if we have 5 or fewer
                        page = i + 1;
                      } else {
                        // Calculate visible page range
                        const half = Math.floor(5 / 2);
                        let start = Math.max(1, currentPage - half);
                        let end = Math.min(totalPages, start + 4);
                        
                        // Adjust start if we're too close to the end
                        if (end - start < 4) {
                          start = Math.max(1, end - 4);
                        }
                        
                        page = start + i;
                      }
                      
                      return (
                        <Button
                          key={page}
                          variant={currentPage === page ? "default" : "outline"}
                          size="sm"
                          onClick={() => goToPage(page)}
                          className="w-10"
                        >
                          {page}
                        </Button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={goToNext}
                      disabled={currentPage === totalPages}
                    >
                      Próximo
                      <ChevronRight className="h-4 w-4 ml-1" />
                    </Button>
                  </div>
                </div>
                
                <div className="text-center mt-3">
                  <p className="text-sm text-gray-600">
                    Exibindo {startIndex + 1}-{Math.min(endIndex, filteredEvents.length)} de {filteredEvents.length} sessões
                  </p>
                </div>
              </CardContent>
            </Card>
          )}
            </section>
          </div>
        </main>
      </div>
    </>
  );
}