import React, { useState, useEffect } from 'react';
import { Activity, Search, Filter, X, Calendar, User, Download, FileText, Loader2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { formatDateSafe } from '@/lib/dateUtils';
import { motion } from 'framer-motion';
import { Helmet } from 'react-helmet';
import { useQuery } from '@tanstack/react-query';
import { useLocation } from 'wouter';

// Interface para atividade legislativa
interface LegislativeActivity {
  id: number;
  title: string;
  description: string;
  type: string;
  status: string;
  sessionDate: string;
  authors: Array<{
    id: string;
    name: string;
    avatarUrl?: string;
  }>;
}

// Interface para a resposta da API
interface ActivitiesResponse {
  activities: LegislativeActivity[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    pages: number;
  };
  filters: {
    activityTypes: string[];
    statusTypes: string[];
    exercises: string[];
  };
}

// Interface para vereadores
interface Councilor {
  id: string;
  name: string;
}

// Componente para filtro de vereadores
function CouncilorFilter({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { data: councilors = [] } = useQuery<Councilor[]>({
    queryKey: ['/api/public/councilors'],
    queryFn: async () => {
      const res = await fetch('/api/public/councilors');
      if (!res.ok) {
        throw new Error('Erro ao carregar vereadores');
      }
      return res.json();
    }
  });

  return (
    <div className="flex flex-col items-stretch gap-2">
      <label htmlFor="filter-councilor" className="text-sm font-medium text-gray-700">Vereador</label>
      <select 
        id="filter-councilor"
        value={value} 
        onChange={(e) => onChange(e.target.value)}
        className="w-full h-10 px-3 border border-gray-300 rounded-md bg-white text-sm focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-green-500"
      >
        <option value="">Todos os vereadores</option>
        {councilors.map((councilor) => (
          <option key={councilor.id} value={councilor.id}>
            {councilor.name}
          </option>
        ))}
      </select>
    </div>
  );
}

// Componente para badge do autor
function AuthorBadge({ authorId, onRemove }: { authorId: string; onRemove: () => void }) {
  const { data: councilors = [] } = useQuery<Councilor[]>({
    queryKey: ['/api/public/councilors']
  });

  const selectedCouncilor = councilors.find(c => c.id === authorId);
  const authorName = selectedCouncilor ? selectedCouncilor.name : 'Vereador';

  return (
    <Badge variant="outline" className="flex items-center gap-1 bg-green-50">
      <span>Vereador: {authorName}</span>
      <X 
        className="h-3 w-3 ml-1 cursor-pointer" 
        onClick={onRemove}
      />
    </Badge>
  );
}

export default function AtividadesPage() {
  const [location] = useLocation();
  
  // Estados para filtros e paginação
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [exercise, setExercise] = useState('');
  const [status, setStatus] = useState('');
  const [author, setAuthor] = useState('');
  const [page, setPage] = useState(1);
  const ITEMS_PER_PAGE = 8;
  
  // Effect para detectar parâmetros de URL e aplicar filtros automaticamente
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const tipoParam = urlParams.get('tipo');
    const exerciseParam = urlParams.get('exercicio');
    const searchParam = urlParams.get('search');
    
    if (tipoParam && tipoParam !== type) {
      setType(tipoParam);
    }
    if (exerciseParam !== null) {
      setExercise(exerciseParam);
    }
    if (searchParam !== null) {
      setSearch(searchParam);
    }
  }, []); // Remove location dependency to prevent infinite loops
  
  // Resetar página quando filtros mudam
  useEffect(() => {
    setPage(1);
  }, [search, type, exercise, status, author]);

  // Scroll para o topo quando a página for carregada
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Construir query string para filtros e paginação
  const getQueryString = () => {
    const params = new URLSearchParams();
    if (search) params.append('search', search);
    if (type) params.append('activityType', type);
    if (exercise) params.append('exercicio', exercise);
    if (status) params.append('status', status);
    if (author) params.append('author', author);
    params.append('page', page.toString());
    params.append('limit', ITEMS_PER_PAGE.toString());
    return params.toString();
  };
  
  // Query para buscar atividades em tempo real
  const { data: response, isLoading, error } = useQuery<ActivitiesResponse>({
    queryKey: ['/api/public/legislative-activities', search, type, exercise, status, author, page],
    queryFn: async () => {
      const queryString = getQueryString();
      const url = `/api/public/legislative-activities${queryString ? `?${queryString}` : ''}`;
      const res = await fetch(url, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include'
      });
      
      if (!res.ok) {
        throw new Error(`Erro ao carregar atividades: ${res.status}`);
      }
      
      return res.json();
    },
    refetchInterval: 30000, // Atualizar a cada 30 segundos para dados em tempo real
    refetchOnWindowFocus: true,
    refetchOnMount: true,
  });
  
  // Extrair dados da resposta
  const activities = response?.activities || [];
  const filterOptions = response?.filters || { activityTypes: [], statusTypes: [], exercises: [] };
  const pagination = response?.pagination || { total: 0, page: 1, limit: ITEMS_PER_PAGE, pages: 1 };
  const totalActivities = pagination.total;
  
  // Formatar data para exibição
  const formatDate = (dateString: string) => formatDateSafe(dateString);

  // Função para limpar todos os filtros
  const clearFilters = () => {
    setSearch('');
    setType('');
    setExercise('');
    setStatus('');
    setAuthor('');
  };

  // Função para fazer download do arquivo da atividade
  const handleDownload = async (activityId: number, activityTitle: string) => {
    try {
      const response = await fetch(`/api/public/activities/${activityId}/download`, {
        method: 'GET',
        credentials: 'include'
      });
      
      if (!response.ok) {
        throw new Error('Arquivo não encontrado');
      }
      
      // Obter o nome do arquivo do cabeçalho ou usar um padrão
      const contentDisposition = response.headers.get('Content-Disposition');
      let filename = `${activityTitle.replace(/[^a-zA-Z0-9]/g, '_')}.pdf`;
      
      if (contentDisposition) {
        const filenameMatch = contentDisposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/);
        if (filenameMatch && filenameMatch[1]) {
          filename = filenameMatch[1].replace(/['"]/g, '');
        }
      }
      
      // Criar blob e fazer download
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Erro ao fazer download:', error);
      alert('Não foi possível fazer o download do arquivo. O arquivo pode não estar disponível.');
    }
  };

  // Determinar cor do badge de status - atualizado conforme banco de dados
  const getStatusBadgeClass = (status: string) => {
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

  // Determinar cor do badge de tipo
  const getTypeBadgeClass = (type: string) => {
    switch (type.toLowerCase()) {
      case 'projeto de lei':
        return 'bg-purple-100 text-purple-800';
      case 'moção':
        return 'bg-indigo-100 text-indigo-800';
      case 'requerimento':
        return 'bg-teal-100 text-teal-800';
      case 'emenda':
        return 'bg-pink-100 text-pink-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  // Aplicar filtros e buscar atividades (os filtros são aplicados automaticamente via useQuery)
  const applyFilters = () => {
    // Os filtros são aplicados automaticamente através do useQuery
    // que monitora as mudanças em search, type e status
  };

  return (
    <>
      <Helmet>
        <title>Atividades Legislativas | Sistema Legislativo</title>
        <meta name="description" content="Acompanhe as atividades legislativas da Câmara Municipal com ferramentas de busca e filtros avançados." />
      </Helmet>
      
      {/* Hero Section */}
      <div className="text-white py-16" style={{ background: 'var(--public-hero-gradient)' }}>
        <div className="max-w-7xl mx-auto px-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-4xl font-bold mb-4">Atividades Legislativas</h1>
              <p className="text-xl text-white opacity-90 max-w-2xl">
                Acompanhe projetos de lei, moções, requerimentos e outras atividades legislativas 
                da Câmara Municipal. Mantenha-se informado sobre as decisões que impactam nossa cidade.
              </p>
            </div>
            <div className="hidden lg:block">
              <div className="w-32 h-32 bg-white bg-opacity-20 rounded-full flex items-center justify-center">
                <Activity size={64} className="text-white" />
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto py-8 px-4">
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
          <aside className="rounded-lg border bg-white p-4 shadow-sm lg:sticky lg:top-6" aria-label="Filtros de atividades">
            <h2 className="mb-4 text-base font-semibold text-gray-900">Filtros</h2>
            <div className="space-y-4">
              <div>
                <label htmlFor="activity-search" className="mb-2 block text-sm font-medium text-gray-700">Buscar atividades</label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                  <Input id="activity-search" placeholder="Título, tipo ou palavra-chave..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
                </div>
              </div>
              <div>
                <label htmlFor="activity-type" className="mb-2 block text-sm font-medium text-gray-700">Tipo</label>
                <select id="activity-type" value={type} onChange={(e) => setType(e.target.value)} className="h-10 w-full rounded-md border border-gray-300 bg-white px-3 text-sm focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-500">
                  <option value="">Todos os tipos</option>
                  {filterOptions.activityTypes.map((activityType, index) => <option key={`${activityType}-${index}`} value={activityType}>{activityType}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="activity-exercise" className="mb-2 block text-sm font-medium text-gray-700">Exercício</label>
                <select id="activity-exercise" value={exercise} onChange={(e) => setExercise(e.target.value)} className="h-10 w-full rounded-md border border-gray-300 bg-white px-3 text-sm focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-500">
                  <option value="">Todos os exercícios</option>
                  {filterOptions.exercises.map((year, index) => <option key={`${year}-${index}`} value={year}>{year}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="activity-status" className="mb-2 block text-sm font-medium text-gray-700">Situação</label>
                <select id="activity-status" value={status} onChange={(e) => setStatus(e.target.value)} className="h-10 w-full rounded-md border border-gray-300 bg-white px-3 text-sm focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-500">
                  <option value="">Todas as situações</option>
                  {filterOptions.statusTypes.map((statusType, index) => <option key={`${statusType}-${index}`} value={statusType}>{statusType}</option>)}
                </select>
              </div>
              <div className="space-y-2">
                <CouncilorFilter value={author} onChange={setAuthor} />
              </div>
              {(search || type || exercise || status || author) && (
                <Button variant="outline" size="sm" onClick={clearFilters} className="w-full">
                  <X className="mr-1 h-4 w-4" />Limpar filtros
                </Button>
              )}
            </div>
          </aside>

          <main className="min-w-0">

        {/* Resumo dos filtros aplicados */}
        {(search || type || exercise || status || author) && (
          <div className="mb-6 flex flex-wrap gap-2 items-center">
            <span className="text-sm text-gray-500">
              Filtros aplicados:
            </span>
            
            {search && (
              <Badge variant="outline" className="flex items-center gap-1 bg-green-50">
                <span>Texto: {search}</span>
                <X 
                  className="h-3 w-3 ml-1 cursor-pointer" 
                  onClick={() => setSearch('')}
                />
              </Badge>
            )}
            
            {type && (
              <Badge variant="outline" className="flex items-center gap-1 bg-green-50">
                <span>Tipo: {type}</span>
                <X 
                  className="h-3 w-3 ml-1 cursor-pointer" 
                  onClick={() => setType('')}
                />
              </Badge>
            )}

            {exercise && (
              <Badge variant="outline" className="flex items-center gap-1 bg-green-50">
                <span>Exercício: {exercise}</span>
                <X
                  className="h-3 w-3 ml-1 cursor-pointer"
                  onClick={() => setExercise('')}
                />
              </Badge>
            )}
            
            {status && (
              <Badge variant="outline" className="flex items-center gap-1 bg-green-50">
                <span>Situação: {status}</span>
                <X 
                  className="h-3 w-3 ml-1 cursor-pointer" 
                  onClick={() => setStatus('')}
                />
              </Badge>
            )}
            
            {author && (
              <AuthorBadge 
                authorId={author} 
                onRemove={() => setAuthor('')}
              />
            )}
          </div>
        )}

        {/* Cabeçalho dos Resultados */}
        <div className="mb-6 bg-white rounded-lg border p-4">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-3">
              <h2 className="text-lg font-semibold text-gray-900">Atividades Encontradas</h2>
              <Badge variant="outline" className="bg-green-50 text-green-700">
                {totalActivities} {totalActivities === 1 ? 'atividade' : 'atividades'}
              </Badge>
            </div>
            
            {totalActivities > 0 && (
              <div className="text-sm text-gray-500">
                Ordenado por data (mais recente primeiro)
              </div>
            )}
          </div>
        </div>

        {/* Lista de atividades */}
        {isLoading ? (
          <div className="flex justify-center py-20">
            <div className="flex flex-col items-center">
              <div className="animate-spin w-8 h-8 border-4 border-green-600 border-t-transparent rounded-full mb-4"></div>
              <p className="text-gray-500">Carregando atividades...</p>
            </div>
          </div>
        ) : error ? (
          <div className="text-center py-20 bg-gray-50 rounded-lg">
            <p className="text-red-500 mb-4">Ocorreu um erro ao carregar as atividades: {error.message}</p>
          </div>
        ) : (
          <div>
            {activities.length > 0 ? (
              <div className="space-y-4">
                {activities.map((activity, index) => (
                  <motion.div
                    key={activity.id}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.05, duration: 0.3 }}
                    className="bg-white rounded-lg border shadow-sm p-3 hover:shadow-md transition-shadow sm:p-4"
                  >
                    <div className="flex items-start justify-between">
                      {/* Informações principais da atividade */}
                      <div className="flex-1">
                        <div className="mb-2 flex items-center">
                          <div className="mr-3 flex h-8 w-8 items-center justify-center rounded-lg bg-green-100">
                            <FileText className="h-4 w-4 text-green-600" />
                          </div>
                          <div>
                            <h3 className="text-base font-semibold text-gray-900">
                              {activity.title}
                            </h3>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500">
                              <span className="flex items-center">
                                <Calendar className="h-3 w-3 mr-1" />
                                <span>Data: {formatDate(activity.sessionDate)}</span>
                              </span>
                              <span>•</span>
                              <Badge className={getTypeBadgeClass(activity.type)}>
                                {activity.type}
                              </Badge>
                            </div>
                          </div>
                        </div>
                        
                        {/* Descrição */}
                        <div className="mb-2">
                          <p className="line-clamp-2 text-sm leading-5 text-gray-700">
                            {activity.description}
                          </p>
                        </div>
                        
                        {/* Autores */}
                        {activity.authors && activity.authors.length > 0 && (
                          <div className="mb-2 flex flex-wrap items-center gap-1.5">
                            <span className="text-xs text-gray-500">Autores:</span>
                            <div className="flex flex-wrap gap-1">
                              {activity.authors.map((author, authorIndex) => (
                                <div key={`${author.id}-${authorIndex}`} className="flex items-center gap-1.5 rounded-full bg-gray-50 px-2 py-0.5">
                                  <User className="h-3 w-3 text-gray-600" />
                                  <span className="text-xs text-gray-700">{author.name}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                        
                        {/* Status e ações na mesma linha */}
                        <div className="flex items-center justify-between">
                          <div className="flex items-center">
                            <span className="mr-2 text-xs text-gray-500">Situação:</span>
                            <Badge className={getStatusBadgeClass(activity.status)}>
                              {activity.status}
                            </Badge>
                          </div>
                          
                          <div className="flex items-center space-x-3">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleDownload(activity.id, activity.title)}
                              className="flex h-8 items-center gap-2 hover:bg-green-50 hover:border-green-300"
                            >
                              <Download className="h-4 w-4" />
                              Baixar
                            </Button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>
            ) : (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.4 }}
                className="text-center py-20 bg-gray-50 rounded-lg"
              >
                <Activity className="h-16 w-16 text-gray-300 mx-auto mb-4" />
                <h3 className="text-xl font-medium text-gray-700 mb-2">Nenhuma atividade encontrada</h3>
                <p className="text-gray-500 max-w-md mx-auto">
                  Não foram encontradas atividades com os filtros selecionados. Tente ajustar os critérios de busca.
                </p>
              </motion.div>
            )}
            
            {/* Paginação */}
            {activities.length > 0 && (
              <Pagination
                currentPage={page}
                totalPages={pagination.pages}
                totalItems={totalActivities}
                itemsPerPage={ITEMS_PER_PAGE}
                onPageChange={setPage}
                itemName="atividades"
              />
            )}
          </div>
        )}
          </main>
        </div>
      </div>
    </>
  );
}