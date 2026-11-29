import React, { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useLocation } from 'wouter';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { formatDateSafe } from '@/lib/dateUtils';
import { 
  FileText, 
  Search, 
  Calendar, 
  FilterX, 
  Download, 
  ChevronLeft, 
  ChevronRight,
  Loader2,
  X
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Helmet } from 'react-helmet';

// Interface para documento
interface Document {
  id: number;
  documentNumber: number;
  documentType: string;
  documentDate: string;
  authorType: string;
  description: string;
  filePath?: string;
  fileName?: string;
  fileType?: string;
  status: string;
  activityId?: number;
  eventId?: number;
  parentDocumentId?: number;
  createdAt: string;
  updatedAt: string;
}

// Interface para paginação
interface Pagination {
  total: number;
  page: number;
  limit: number;
  pages: number;
}

// Interface para filtros disponíveis
interface Filters {
  documentTypes: string[];
  statusTypes: string[];
}

// Interface para a resposta da API
interface DocumentsResponse {
  documents: Document[];
  pagination: Pagination;
  filters: Filters;
}

export default function DocumentosPage() {
  const [location] = useLocation();
  
  // Estados para filtros e paginação
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [status, setStatus] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  // Construir query string para filtros e paginação (igual às atividades legislativas)
  const getQueryString = () => {
    const params = new URLSearchParams();
    if (search) params.append('search', search);
    if (type) params.append('tipo', type);
    if (status) params.append('status', status);
    params.append('page', page.toString());
    params.append('limit', limit.toString());
    if (startDate) params.append('startDate', startDate);
    if (endDate) params.append('endDate', endDate);
    return params.toString();
  };

  // Query para buscar documentos usando TanStack Query (igual às atividades legislativas)
  const { data, isLoading, error } = useQuery<DocumentsResponse>({
    queryKey: ['/api/public/documents', search, type, status, startDate, endDate, page, limit],
    queryFn: async () => {
      const queryString = getQueryString();
      const url = `/api/public/documents${queryString ? `?${queryString}` : ''}`;
      
      const res = await fetch(url, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include'
      });
      
      if (!res.ok) {
        throw new Error(`Erro ao carregar documentos: ${res.status}`);
      }
      
      return res.json();
    },
    refetchInterval: 30000, // Atualizar a cada 30 segundos para dados em tempo real
    refetchOnWindowFocus: true,
    refetchOnMount: true,
  });

  // Formatar data para exibição
  const formatDate = (dateString: string) => formatDateSafe(dateString);

  // Função para limpar todos os filtros
  const clearFilters = () => {
    setSearch('');
    setType('');
    setStatus('');
    setStartDate('');
    setEndDate('');
    setPage(1);
  };

  // Scroll para o topo quando a página for carregada
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Ler parâmetros da URL uma única vez (igual às atividades legislativas)
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const tipoParam = urlParams.get('tipo');
    
    if (tipoParam && tipoParam !== type) {
      setType(tipoParam);
    }
  }, []); // Remove location dependency to prevent infinite loops

  // Resetar página quando filtros mudam
  useEffect(() => {
    setPage(1);
  }, [search, type, status, startDate, endDate]);

  // Função para baixar arquivo
  const downloadFile = (document: Document) => {
    if (document.filePath) {
      window.open(`/api/public/document-download/${document.id}`, '_blank');
    }
  };

  // Determinar cor do badge de status
  const getStatusBadgeClass = (status: string) => {
    switch (status.toLowerCase()) {
      case 'vigente':
        return 'bg-green-100 text-green-800 hover:bg-green-200';
      case 'revogada':
        return 'bg-red-100 text-red-800 hover:bg-red-200';
      case 'alterada':
        return 'bg-yellow-100 text-yellow-800 hover:bg-yellow-200';
      case 'suspenso':
        return 'bg-orange-100 text-orange-800 hover:bg-orange-200';
      default:
        return 'bg-blue-100 text-blue-800 hover:bg-blue-200';
    }
  };

  // Renderizar grid de documentos
  const renderDocumentGrid = () => {
    if (!data || !data.documents.length) {
      return (
        <div className="text-center py-20 bg-gray-50 rounded-lg">
          <FileText className="h-16 w-16 text-gray-300 mx-auto mb-4" />
          <h3 className="text-xl font-medium text-gray-700 mb-2">Nenhum documento encontrado</h3>
          <p className="text-gray-500 max-w-md mx-auto">
            Tente ajustar os filtros ou realizar uma nova busca para encontrar o que procura.
          </p>
        </div>
      );
    }

    return (
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {data.documents.map(doc => (
          <Card key={doc.id} className="h-full transition-shadow hover:shadow-md">
            <CardHeader className="p-3 pb-1">
              <div className="flex justify-between items-start">
                <div>
                  <CardTitle className="flex items-center text-sm">
                    <FileText className="mr-2 h-4 w-4 text-blue-600" />
                    {doc.documentType} Nº {doc.documentNumber}
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {formatDate(doc.documentDate)}
                  </CardDescription>
                </div>
                <Badge className={`text-xs ${getStatusBadgeClass(doc.status)}`}>
                  {doc.status}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="px-3 py-1">
              <p className="line-clamp-2 text-sm text-gray-700">{doc.description}</p>
            </CardContent>
            <CardFooter className="flex justify-between border-t px-3 py-2">
              <Link href={`/public/documentos/${doc.id}`}>
                <span className="text-xs text-blue-600 hover:underline flex items-center">
                  Ver detalhes
                  <ChevronRight className="h-3 w-3 ml-1" />
                </span>
              </Link>
              {doc.filePath && (
                <Button 
                  variant="ghost" 
                  size="sm" 
                  className="text-xs text-blue-600 hover:underline flex items-center"
                  onClick={() => downloadFile(doc)}
                >
                  <Download className="h-3 w-3 mr-1" />
                  Baixar
                </Button>
              )}
            </CardFooter>
          </Card>
        ))}
      </div>
    );
  };

  // Renderizar tabela de documentos
  const renderDocumentTable = () => {
    if (!data || !data.documents.length) {
      return (
        <div className="text-center py-20 bg-gray-50 rounded-lg">
          <FileText className="h-16 w-16 text-gray-300 mx-auto mb-4" />
          <h3 className="text-xl font-medium text-gray-700 mb-2">Nenhum documento encontrado</h3>
          <p className="text-gray-500 max-w-md mx-auto">
            Tente ajustar os filtros ou realizar uma nova busca para encontrar o que procura.
          </p>
        </div>
      );
    }

    return (
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b bg-gray-50">
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Tipo</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Número</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Data</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Descrição</th>
              <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
              <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {data.documents.map(doc => (
              <tr key={doc.id} className="hover:bg-gray-50">
                <td className="px-4 py-2.5 text-sm">{doc.documentType}</td>
                <td className="px-4 py-2.5 text-sm">{doc.documentNumber}</td>
                <td className="px-4 py-2.5 text-sm">{formatDate(doc.documentDate)}</td>
                <td className="px-4 py-2.5 text-sm">
                  <div className="line-clamp-2">{doc.description}</div>
                </td>
                <td className="px-4 py-2.5 text-sm text-right">
                  <Badge className={getStatusBadgeClass(doc.status)}>
                    {doc.status}
                  </Badge>
                </td>
                <td className="px-4 py-2.5 text-sm text-right">
                  <div className="flex justify-end space-x-2">
                    <Link href={`/public/documentos/${doc.id}`}>
                      <span className="text-blue-600 hover:underline text-xs">
                        Ver detalhes
                      </span>
                    </Link>
                    {doc.filePath && (
                      <Button 
                        variant="ghost" 
                        size="sm" 
                        className="text-xs text-blue-600 hover:underline"
                        onClick={() => downloadFile(doc)}
                      >
                        Baixar
                      </Button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  // Renderizar paginação
  const renderPagination = () => {
    if (!data || !data.pagination || data.pagination.pages <= 1) {
      return null;
    }

    return (
      <div className="flex flex-col md:flex-row justify-between items-center gap-4 mt-6">
        <div className="text-sm text-gray-500 w-full md:w-auto text-center md:text-left">
          Mostrando {(data.pagination.page - 1) * data.pagination.limit + 1} a{' '}
          {Math.min(data.pagination.page * data.pagination.limit, data.pagination.total)}{' '}
          de {data.pagination.total} documentos
        </div>
        <div className="flex space-x-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage(p => Math.max(1, p - 1))}
            disabled={page === 1}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          
          {Array.from({ length: Math.min(5, data.pagination.pages) }, (_, i) => {
            let pageNum;
            if (data.pagination.pages <= 5) {
              pageNum = i + 1;
            } else if (page <= 3) {
              pageNum = i + 1;
            } else if (page >= data.pagination.pages - 2) {
              pageNum = data.pagination.pages - 4 + i;
            } else {
              pageNum = page - 2 + i;
            }
            
            return (
              <Button
                key={pageNum}
                variant={page === pageNum ? "default" : "outline"}
                size="sm"
                onClick={() => setPage(pageNum)}
              >
                {pageNum}
              </Button>
            );
          })}
          
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage(p => Math.min(data?.pagination.pages || 1, p + 1))}
            disabled={page === (data?.pagination.pages || 1)}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    );
  };

  return (
    <>
      <Helmet>
        <title>Documentos Públicos - Sistema Legislativo</title>
        <meta name="description" content="Acesse documentos oficiais, decretos, leis, e outros documentos públicos do Sistema Legislativo." />
      </Helmet>

      <section className="py-16 text-white" style={{ background: 'var(--public-hero-gradient)' }}>
        <div className="mx-auto max-w-7xl px-4">
          <div className="flex items-center justify-between gap-8">
            <div>
              <h1 className="mb-4 text-4xl font-bold">Documentos Públicos</h1>
              <p className="max-w-2xl text-xl text-white/90">
                Consulte leis, decretos, atas e outros documentos oficiais da Câmara Municipal.
                Pesquise e acompanhe os arquivos públicos em um só lugar.
              </p>
            </div>
            <div className="hidden lg:block" aria-hidden="true">
              <div className="flex h-32 w-32 items-center justify-center rounded-full bg-white/20">
                <FileText size={64} className="text-white" />
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 py-8">
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        <Card className="lg:sticky lg:top-6">
          <CardHeader className="p-4 pb-2">
            <CardTitle className="text-base">Filtros</CardTitle>
            <CardDescription>Refine os documentos exibidos.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 p-4 pt-2">
            <div className="space-y-2">
              <label htmlFor="document-search" className="text-sm font-medium text-gray-700">Buscar</label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <Input id="document-search" placeholder="Pesquisar documentos..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-gray-700">Tipo</label>
              <Select value={type || "all"} onValueChange={(value) => setType(value === "all" ? "" : value)}>
                <SelectTrigger><SelectValue placeholder="Todos os tipos" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos os tipos</SelectItem>
                  {data?.filters.documentTypes.map(docType => <SelectItem key={docType} value={docType}>{docType}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-gray-700">Situação</label>
              <Select value={status || "all"} onValueChange={(value) => setStatus(value === "all" ? "" : value)}>
                <SelectTrigger><SelectValue placeholder="Todas as situações" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas as situações</SelectItem>
                  {data?.filters.statusTypes.map(statusType => <SelectItem key={statusType} value={statusType}>{statusType}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <label htmlFor="document-start-date" className="text-sm font-medium text-gray-700">Data inicial</label>
              <Input id="document-start-date" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </div>
            <div className="space-y-2">
              <label htmlFor="document-end-date" className="text-sm font-medium text-gray-700">Data final</label>
              <Input id="document-end-date" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </div>
            {(type || status || search || startDate || endDate) && (
              <Button variant="outline" onClick={clearFilters} className="w-full">
                <FilterX className="mr-2 h-4 w-4" />Limpar filtros
              </Button>
            )}
          </CardContent>
        </Card>

        <div className="min-w-0">
          {(type || status || search || startDate || endDate) && (
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <span className="text-sm text-gray-600">Filtros aplicados:</span>
              {type && <Badge variant="secondary" className="flex items-center gap-1">Tipo: {type}<button aria-label="Remover filtro de tipo" onClick={() => setType('')} className="ml-1 rounded-full p-0.5 hover:bg-gray-300"><X className="h-3 w-3" /></button></Badge>}
              {status && <Badge variant="secondary" className="flex items-center gap-1">Situação: {status}<button aria-label="Remover filtro de situação" onClick={() => setStatus('')} className="ml-1 rounded-full p-0.5 hover:bg-gray-300"><X className="h-3 w-3" /></button></Badge>}
              {search && <Badge variant="secondary" className="flex items-center gap-1">Busca: "{search}"<button aria-label="Remover busca" onClick={() => setSearch('')} className="ml-1 rounded-full p-0.5 hover:bg-gray-300"><X className="h-3 w-3" /></button></Badge>}
              {(startDate || endDate) && <Badge variant="secondary">Período: {startDate || "início"} – {endDate || "hoje"}</Badge>}
            </div>
          )}
          <div className="mb-4 flex items-center justify-between">
        <div className="text-sm text-gray-500">
          {data?.pagination.total || 0} documentos encontrados
        </div>
        
        <Tabs defaultValue="grid" onValueChange={(v) => setViewMode(v as 'grid' | 'list')}>
          <TabsList className="grid w-[200px] grid-cols-2">
            <TabsTrigger value="grid">Grade</TabsTrigger>
            <TabsTrigger value="list">Lista</TabsTrigger>
          </TabsList>
        </Tabs>
          </div>

      {isLoading ? (
        <div className="flex justify-center py-20">
          <div className="flex flex-col items-center">
            <Loader2 className="h-8 w-8 text-blue-600 animate-spin mb-4" />
            <p className="text-gray-500">Carregando documentos...</p>
          </div>
        </div>
      ) : error ? (
        <div className="text-center py-20 bg-gray-50 rounded-lg">
          <p className="text-red-500 mb-4">Ocorreu um erro ao carregar os documentos.</p>
          <Button onClick={() => window.location.reload()} variant="outline">
            Tentar novamente
          </Button>
        </div>
      ) : (
        <div>
          {viewMode === 'grid' ? renderDocumentGrid() : renderDocumentTable()}
          {renderPagination()}
        </div>
          )}
        </div>
      </div>
      </div>
    </>
  );
}