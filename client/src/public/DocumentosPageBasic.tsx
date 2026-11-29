import React, { useState, useEffect } from 'react';
import { useLocation } from 'wouter';
import { formatDateSafe } from '@/lib/dateUtils';
import { FileText, Loader2, Search, Filter, X, Download, Eye } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import { 
  Select, 
  SelectContent, 
  SelectItem, 
  SelectTrigger, 
  SelectValue 
} from '@/components/ui/select';
import { 
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { motion } from 'framer-motion';
import { Helmet } from 'react-helmet';

// Interface para documento
interface Document {
  id: number;
  documentNumber: number;
  documentType: string;
  category?: string | null;
  documentDate: string;
  description: string;
  status: string;
  filePath?: string;
  fileName?: string;
}

// Interface para a resposta da API
interface DocumentsResponse {
  documents: Document[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    pages: number;
  };
  filters: {
    documentTypes: string[];
    documentCategories: string[];
    statusTypes: string[];
    exercises: string[];
  };
}

export default function DocumentosPageBasic() {
  // Hook para navegação
  const [, setLocation] = useLocation();
  
  // Estados para filtros e paginação
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [documents, setDocuments] = useState<Document[]>([]);
  const [filterOptions, setFilterOptions] = useState<{
    documentTypes: string[];
    documentCategories: string[];
    statusTypes: string[];
    exercises: string[];
  }>({
    documentTypes: [],
    documentCategories: [],
    statusTypes: [],
    exercises: []
  });
  
  // Estados para filtros e paginação
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [category, setCategory] = useState('');
  const [exercise, setExercise] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 8,
    pages: 1
  });
  const ITEMS_PER_PAGE = 8;
  const totalDocuments = pagination.total;
  
  // Resetar página quando filtros mudam
  useEffect(() => {
    setPage(1);
  }, [search, type, category, exercise, status]);

  // Construir query string para filtros e paginação
  const getQueryString = () => {
    const params = new URLSearchParams();
    if (search) params.append('search', search);
    if (type) params.append('tipo', type);
    if (category) params.append('categoria', category);
    if (exercise) params.append('exercicio', exercise);
    if (status) params.append('status', status);
    params.append('page', page.toString());
    params.append('limit', ITEMS_PER_PAGE.toString());
    return params.toString();
  };
  
  // Formatar data para exibição
  const formatDate = (dateString: string) => formatDateSafe(dateString);

  // Função para limpar todos os filtros
  const clearFilters = () => {
    setSearch('');
    setType('');
    setCategory('');
    setExercise('');
    setStatus('');
  };

  // Função para carregar documentos com os filtros aplicados
  const fetchDocuments = async () => {
    try {
      setIsLoading(true);
      const queryString = getQueryString();
      const url = `/api/public/documents?${queryString}`;
      
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include'
      });
      
      if (!response.ok) {
        throw new Error(`Erro ao carregar documentos: ${response.status}`);
      }
      
      const data: DocumentsResponse = await response.json();
      
      setDocuments(data.documents || []);
      setFilterOptions({
        documentTypes: data.filters?.documentTypes || [],
        documentCategories: data.filters?.documentCategories || [],
        statusTypes: data.filters?.statusTypes || [],
        exercises: data.filters?.exercises || []
      });
      setPagination(data.pagination || { total: 0, page: 1, limit: ITEMS_PER_PAGE, pages: 1 });
      setError(null);
    } catch (err) {
      console.error('Erro ao buscar documentos:', err);
      setError(err instanceof Error ? err : new Error('Erro desconhecido'));
    } finally {
      setIsLoading(false);
    }
  };
  
  // Scroll para o topo quando a página for carregada
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Ler parâmetros da URL uma única vez (igual às atividades legislativas)
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const tipoParam = urlParams.get('tipo');
    const categoryParam = urlParams.get('categoria');
    const exerciseParam = urlParams.get('exercicio');
    const searchParam = urlParams.get('search');
    
    if (tipoParam && tipoParam !== type) {
      setType(tipoParam);
    }
    if (categoryParam !== null) {
      setCategory(categoryParam);
    }
    if (exerciseParam !== null) {
      setExercise(exerciseParam);
    }
    if (searchParam !== null) {
      setSearch(searchParam);
    }
  }, []); // Remove location dependency to prevent infinite loops

  // Efeito para carregar documentos na inicialização e quando filtros/página mudam
  useEffect(() => {
    fetchDocuments();
  }, [search, type, category, exercise, status, page]);

  // Determinar cor do badge de status
  const getStatusBadgeClass = (status: string) => {
    switch (status.toLowerCase()) {
      case 'vigente':
        return 'bg-green-100 text-green-800';
      case 'revogada':
        return 'bg-red-100 text-red-800';
      case 'alterada':
        return 'bg-yellow-100 text-yellow-800';
      case 'suspenso':
        return 'bg-orange-100 text-orange-800';
      default:
        return 'bg-blue-100 text-blue-800';
    }
  };

  // Função para download do documento
  const handleDownload = (doc: Document) => {
    if (!doc.filePath) return;
    
    const link = document.createElement('a');
    link.href = `/api/public/document-download/${doc.id}`;
    link.download = doc.fileName || `${doc.documentType}-${doc.documentNumber}.pdf`;
    link.target = '_blank';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <>
      <Helmet>
        <title>Documentos Públicos | Sistema Legislativo</title>
        <meta name="description" content="Consulte documentos públicos da Câmara Municipal com ferramentas de busca e filtros avançados." />
      </Helmet>
      
      {/* Hero Section */}
      <div className="text-white py-16" style={{ background: 'var(--public-hero-gradient)' }}>
        <div className="max-w-7xl mx-auto px-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-4xl font-bold mb-4">Documentos Públicos</h1>
              <p className="text-xl text-white opacity-90 max-w-2xl">
                Acesse documentos oficiais, leis, decretos, atas e outros arquivos públicos da 
                Câmara Municipal. Utilize ferramentas de busca avançada para encontrar informações específicas.
              </p>
            </div>
            <div className="hidden lg:block">
              <div className="w-32 h-32 bg-white bg-opacity-20 rounded-full flex items-center justify-center">
                <FileText size={64} className="text-white" />
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto py-8 px-4">
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
          <aside className="rounded-lg border bg-white p-4 shadow-sm lg:sticky lg:top-6" aria-label="Filtros de documentos">
            <div className="mb-4 flex items-center gap-2 text-gray-800">
              <Filter className="h-4 w-4 text-[#0B663C]" />
              <h2 className="text-base font-semibold">Filtros</h2>
            </div>
            <div className="space-y-4">
              <div>
                <label htmlFor="document-basic-search" className="mb-2 block text-sm font-medium text-gray-700">Buscar documentos</label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                  <Input id="document-basic-search" placeholder="Número, tipo ou palavras-chave..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
                </div>
              </div>
              <div>
                <label htmlFor="document-basic-type" className="mb-2 block text-sm font-medium text-gray-700">Tipo</label>
                <select id="document-basic-type" value={type} onChange={(e) => setType(e.target.value)} className="h-10 w-full rounded-md border border-gray-300 bg-white px-3 text-sm focus:border-[#169E58] focus:outline-none focus:ring-2 focus:ring-[#169E58]">
                  <option value="">Todos os tipos</option>
                  {filterOptions.documentTypes.map((docType, index) => <option key={`${docType}-${index}`} value={docType}>{docType}</option>)}
                </select>
              </div>
              {filterOptions.documentCategories.length > 0 && (
                <div>
                  <label htmlFor="document-basic-category" className="mb-2 block text-sm font-medium text-gray-700">Categoria</label>
                  <select id="document-basic-category" value={category} onChange={(e) => setCategory(e.target.value)} className="h-10 w-full rounded-md border border-gray-300 bg-white px-3 text-sm focus:border-[#169E58] focus:outline-none focus:ring-2 focus:ring-[#169E58]">
                    <option value="">Todas as categorias</option>
                    {filterOptions.documentCategories.map((documentCategory, index) => <option key={`${documentCategory}-${index}`} value={documentCategory}>{documentCategory}</option>)}
                  </select>
                </div>
              )}
              <div>
                <label htmlFor="document-basic-exercise" className="mb-2 block text-sm font-medium text-gray-700">Exercício</label>
                <select id="document-basic-exercise" value={exercise} onChange={(e) => setExercise(e.target.value)} className="h-10 w-full rounded-md border border-gray-300 bg-white px-3 text-sm focus:border-[#169E58] focus:outline-none focus:ring-2 focus:ring-[#169E58]">
                  <option value="">Todos os exercícios</option>
                  {filterOptions.exercises.map((year, index) => <option key={`${year}-${index}`} value={year}>{year}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="document-basic-status" className="mb-2 block text-sm font-medium text-gray-700">Situação</label>
                <select id="document-basic-status" value={status} onChange={(e) => setStatus(e.target.value)} className="h-10 w-full rounded-md border border-gray-300 bg-white px-3 text-sm focus:border-[#169E58] focus:outline-none focus:ring-2 focus:ring-[#169E58]">
                  <option value="">Todas as situações</option>
                  {filterOptions.statusTypes.map((statusType, index) => <option key={`${statusType}-${index}`} value={statusType}>{statusType}</option>)}
                </select>
              </div>
              {(search || type || category || exercise || status) && (
                <Button variant="outline" size="sm" onClick={clearFilters} className="w-full">
                  <X className="mr-1 h-4 w-4" />Limpar filtros
                </Button>
              )}
            </div>
          </aside>

          <main className="min-w-0">

        {/* Resumo dos filtros aplicados */}
        {(search || type || category || exercise || status) && (
          <div className="mb-4 flex flex-wrap gap-2 items-center">
            <span className="text-sm text-gray-500">
              Filtros aplicados:
            </span>
            
            {search && (
              <Badge variant="outline" className="flex items-center gap-1 bg-green-50">
                <span>Texto: {search}</span>
                <button aria-label="Remover busca" onClick={() => setSearch('')}><X className="h-3 w-3 ml-1" /></button>
              </Badge>
            )}
            
            {type && (
              <Badge variant="outline" className="flex items-center gap-1 bg-green-50">
                <span>Tipo: {type}</span>
                <button aria-label="Remover filtro de tipo" onClick={() => setType('')}><X className="h-3 w-3 ml-1" /></button>
              </Badge>
            )}

            {category && (
              <Badge variant="outline" className="flex items-center gap-1 bg-green-50">
                <span>Categoria: {category}</span>
                <button aria-label="Remover filtro de categoria" onClick={() => setCategory('')}><X className="h-3 w-3 ml-1" /></button>
              </Badge>
            )}

            {exercise && (
              <Badge variant="outline" className="flex items-center gap-1 bg-green-50">
                <span>Exercício: {exercise}</span>
                <button aria-label="Remover filtro de exercício" onClick={() => setExercise('')}><X className="h-3 w-3 ml-1" /></button>
              </Badge>
            )}
            
            {status && (
              <Badge variant="outline" className="flex items-center gap-1 bg-green-50">
                <span>Situação: {status}</span>
                <button aria-label="Remover filtro de situação" onClick={() => setStatus('')}><X className="h-3 w-3 ml-1" /></button>
              </Badge>
            )}
          </div>
        )}

        {/* Cabeçalho dos Resultados */}
        <div className="mb-4 bg-white rounded-lg border p-3">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-3">
              <h2 className="text-lg font-semibold text-gray-900">Documentos Encontrados</h2>
              <Badge variant="outline" className="bg-green-50 text-[#0B663C]">
                {totalDocuments} {totalDocuments === 1 ? 'documento' : 'documentos'}
              </Badge>
            </div>
            
            {totalDocuments > 0 && (
              <div className="hidden text-sm text-gray-500 sm:block">
                Ordenado por data (mais recente primeiro)
              </div>
            )}
          </div>
        </div>

        {/* Lista de documentos */}
        {isLoading ? (
          <div className="flex justify-center py-20">
            <div className="flex flex-col items-center">
              <Loader2 className="h-8 w-8 text-[#0B663C] animate-spin mb-4" />
              <p className="text-gray-500">Carregando documentos...</p>
            </div>
          </div>
        ) : error ? (
          <div className="text-center py-20 bg-gray-50 rounded-lg">
            <p className="text-red-500 mb-4">Ocorreu um erro ao carregar os documentos: {error.message}</p>
          </div>
        ) : (
          <div>
            {documents.length > 0 ? (
              <div className="space-y-3">
                {documents.map((doc, index) => (
                  <motion.div
                    key={doc.id}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.05, duration: 0.3 }}
                    className="bg-white rounded-lg border shadow-sm p-3 hover:shadow-md transition-shadow sm:p-4"
                  >
                    <div className="flex items-start justify-between">
                      {/* Informações principais do documento */}
                      <div className="flex-1">
                        <div className="mb-2 flex items-center">
                          <div className="mr-3 flex h-8 w-8 items-center justify-center rounded-lg bg-green-100">
                            <FileText className="h-4 w-4 text-[#0B663C]" />
                          </div>
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-base font-semibold text-gray-900">
                                {doc.documentType} Nº {doc.documentNumber}
                              </h3>
                              {doc.category && (
                                <Badge variant="outline" className="border-green-200 bg-green-50 text-[#0B663C]">
                                  {doc.category}
                                </Badge>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500">
                              <span className="flex items-center">
                                <span>Data: {formatDate(doc.documentDate)}</span>
                              </span>
                              <span>•</span>
                              <span>{doc.fileName || 'Documento PDF'}</span>
                            </div>
                          </div>
                        </div>
                        
                        {/* Descrição */}
                        <div className="mb-2">
                          <p className="line-clamp-2 text-sm leading-5 text-gray-700">
                            {doc.description}
                          </p>
                        </div>
                        
                        {/* Status e ações na mesma linha */}
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex items-center">
                            <span className="mr-2 text-xs text-gray-500">Situação:</span>
                            <Badge className={getStatusBadgeClass(doc.status)}>
                              {doc.status}
                            </Badge>
                          </div>
                          
                          <div className="flex flex-wrap items-center gap-2 sm:space-x-3">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setLocation(`/documentos/${doc.id}`)}
                              className="flex h-8 items-center gap-2"
                            >
                              <Eye className="h-4 w-4" />
                              Visualizar
                            </Button>
                            
                            {doc.filePath ? (
                              <Button
                                variant="default"
                                size="sm"
                                onClick={() => handleDownload(doc)}
                                className="flex h-8 items-center gap-2 bg-[#0B663C] hover:bg-[#169E58]"
                              >
                                <Download className="h-4 w-4" />
                                Baixar PDF
                              </Button>
                            ) : (
                              <Button
                                variant="outline"
                                size="sm"
                                disabled
                                className="flex h-8 items-center gap-2 opacity-50"
                              >
                                <Download className="h-4 w-4" />
                                Indisponível
                              </Button>
                            )}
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
                <FileText className="h-16 w-16 text-gray-300 mx-auto mb-4" />
                <h3 className="text-xl font-medium text-gray-700 mb-2">Nenhum documento encontrado</h3>
                <p className="text-gray-500 max-w-md mx-auto">
                  Não foram encontrados documentos com os filtros selecionados. Tente ajustar os critérios de busca.
                </p>
              </motion.div>
            )}
            
            {/* Paginação */}
            {documents.length > 0 && (
              <Pagination
                currentPage={page}
                totalPages={pagination.pages}
                totalItems={totalDocuments}
                itemsPerPage={ITEMS_PER_PAGE}
                onPageChange={setPage}
                itemName="documentos"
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