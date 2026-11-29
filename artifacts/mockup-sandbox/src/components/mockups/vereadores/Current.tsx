import { useState, useEffect, useMemo } from 'react';
import { Users, Loader2 } from 'lucide-react';
import { Card, CardHeader, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { getCouncilorsForYear } from './_data';
import './_group.css';
const getInitials = (name:string) => name.split(' ').map(n=>n[0]).slice(0,2).join('');
const formatDateSafe = (value:string) => value;
function useQuery(options:any) { const year=options.queryKey[1]; const data=useMemo(()=>getCouncilorsForYear(year),[year]); return {data, isLoading:false}; }
export function Current() {
  const [selectedCouncilor, setSelectedCouncilor] = useState<any>(null);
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
      <p className="text-center text-xs text-gray-500 mb-4">Seção atual extraída do site • dados ilustrativos da referência</p>
      <div className="max-w-7xl mx-auto px-4">
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center space-x-3">
            <Users size={32} className="text-blue-600" />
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
                <Loader2 className="h-12 w-12 animate-spin text-blue-600" />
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
                          isSelected ? 'ring-2 ring-blue-500 shadow-lg' : 'hover:shadow-md'
                        }`}
                        onClick={() => setSelectedCouncilor(councilor)}
                        data-testid={`councilor-card-${councilor.id}`}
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
                          className={currentPage === page ? "bg-blue-600 hover:bg-blue-700" : ""}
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
                              {Number(count)}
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
                      onClick={() => window.alert('Ação ilustrativa: contato com o parlamentar. Nenhuma mensagem será enviada.')}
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
