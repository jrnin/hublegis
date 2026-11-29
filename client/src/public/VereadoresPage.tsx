import React, { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'wouter';
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Loader2, Landmark, ChevronRight, Search, Filter, SortAsc, SortDesc } from 'lucide-react';
import { getInitials } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Helmet } from 'react-helmet';

// Interface para o modelo de Vereador (baseado na tabela users do banco de dados)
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
}

// Componente para o cartão de perfil de vereador
const CouncilorCard = ({ councilor }: { councilor: Councilor }) => (
  <Link href={`/public/vereadores/${councilor.slug || councilor.id}`}>
    <Card className="text-center hover:shadow-lg transition-all h-full cursor-pointer">
      <CardHeader className="pb-2 pt-6">
        <div className="flex justify-center mb-4">
          <Avatar className="h-44 w-44 border-4 border-white shadow-md">
            <AvatarImage src={councilor.profileImageUrl} />
            <AvatarFallback className="bg-[#0B663C] text-white text-lg">{getInitials(councilor.name)}</AvatarFallback>
          </Avatar>
        </div>
        <CardTitle className="text-lg">{councilor.name}</CardTitle>
        <CardDescription>{councilor.occupation || 'Vereador'}</CardDescription>          
      </CardHeader>
      <CardContent className="space-y-2">
        {councilor.partido && (
          <Badge variant="default" className="mx-auto bg-green-600 hover:bg-green-700 text-white">
            {councilor.partido}
          </Badge>
        )}
       
      </CardContent>
    </Card>
  </Link>
);

// Componente principal da página de vereadores
export default function VereadoresPage() {
  // Estados para filtros e ordenação
  const [searchTerm, setSearchTerm] = useState('');
  const [partidoFilter, setPartidoFilter] = useState('');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

  // Buscar vereadores da API
  const { data: councilors, isLoading, error } = useQuery<Councilor[]>({
    queryKey: ['/api/public/councilors'],
  });

  // Filtrar e ordenar vereadores
  const filteredAndSortedCouncilors = useMemo(() => {
    if (!councilors) return [];

    let filtered = councilors.filter(councilor => {
      const matchesSearch = councilor.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                           (councilor.occupation && councilor.occupation.toLowerCase().includes(searchTerm.toLowerCase()));
      const matchesPartido = !partidoFilter || councilor.partido === partidoFilter;
      
      return matchesSearch && matchesPartido;
    });

    // Ordenar por nome
    filtered.sort((a, b) => {
      const nameA = a.name.toLowerCase();
      const nameB = b.name.toLowerCase();
      return sortOrder === 'asc' ? nameA.localeCompare(nameB) : nameB.localeCompare(nameA);
    });

    return filtered;
  }, [councilors, searchTerm, partidoFilter, sortOrder]);

  // Obter lista única de partidos para o filtro
  const uniquePartidos = useMemo(() => {
    if (!councilors) return [];
    const partidos = councilors
      .map(c => c.partido)
      .filter((partido): partido is string => Boolean(partido))
      .filter((partido, index, arr) => arr.indexOf(partido) === index)
      .sort();
    return partidos;
  }, [councilors]);

  return (
    <>
      <Helmet>
        <title>Vereadores | Sistema Legislativo</title>
        <meta name="description" content="Conheça os vereadores da Câmara Municipal e seus trabalhos em prol do desenvolvimento da cidade." />
      </Helmet>

      {/* Hero Section */}
      <div className="mx-auto max-w-7xl px-4 py-4">
        <section className="relative min-h-[300px] overflow-hidden rounded-2xl text-white" style={{ background: 'var(--public-hero-gradient)' }}>
          <div className="grid min-h-[300px] md:grid-cols-[1fr_370px]">
            <div className="relative z-10 flex flex-col justify-center px-7 py-8 sm:px-12 sm:py-10 lg:px-[72px]">
              <h1 className="font-sans text-4xl font-bold leading-tight tracking-tight sm:text-[48px]">
                Vereadores
              </h1>
              <p className="mt-5 max-w-[610px] text-[16px] leading-[1.75] text-white/90 sm:text-[17px]">
                Conheça os representantes eleitos que trabalham em prol do
                desenvolvimento de nossa cidade. Acompanhe o trabalho dos
                vereadores e fiscalize o processo legislativo.
              </p>

              <div className="mt-8 flex items-center gap-3">
                <span className="h-2 w-2 rounded-full bg-[#F2C94C]" aria-hidden="true" />
                <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/90">
                  Vozes da comunidade
                </span>
              </div>
            </div>

            <div
              className="relative flex min-h-[190px] items-center justify-center overflow-hidden md:min-h-0 md:rounded-l-[72px]"
              style={{
                background: 'rgb(0 0 0 / 10%)',
              }}
            >
              <div className="pointer-events-none absolute -right-24 -top-28 h-[350px] w-[350px] rounded-full border border-[#F2C94C]/25" aria-hidden="true" />
              <div className="pointer-events-none absolute -right-8 -top-12 h-[255px] w-[255px] rounded-full border border-[#F2C94C]/20" aria-hidden="true" />
              <div className="pointer-events-none absolute bottom-0 left-0 h-px w-full bg-gradient-to-r from-transparent via-[#F2C94C]/70 to-transparent md:hidden" aria-hidden="true" />

              <div className="relative flex h-[160px] w-[160px] items-center justify-center rounded-full border border-white/50 bg-white/15 shadow-[0_18px_55px_rgba(3,35,24,.28)]">
                <div className="absolute inset-[10px] rounded-full border border-[#F2C94C]/35" aria-hidden="true" />
                <div className="flex h-[100px] w-[100px] items-center justify-center rounded-full bg-white/90 text-[#0B663C]">
                  <Landmark aria-hidden="true" size={42} strokeWidth={1.45} />
                </div>
                <span className="absolute -bottom-3 rounded-full border border-white/60 bg-[#252525]/75 px-4 py-1.5 text-[9px] font-bold uppercase tracking-[0.2em] text-white">
                  Urânia · SP
                </span>
              </div>

              <div className="absolute bottom-7 right-8 hidden text-right md:block">
                <p className="text-[9px] font-semibold uppercase tracking-[0.24em] text-white/70">
                  Câmara Municipal
                </p>
                <div className="ml-auto mt-2 h-px w-10 bg-[#F2C94C]/75" />
              </div>
            </div>
          </div>
          <div className="absolute bottom-0 left-0 hidden h-[4px] w-[62%] bg-gradient-to-r from-[#F2C94C] to-transparent md:block" aria-hidden="true" />
        </section>
      </div>

      <section className="bg-gray-50 py-8">
        <div className="max-w-7xl mx-auto px-4">
          <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[320px_minmax(0,1fr)]">
            <main className="order-2 min-w-0 lg:order-2">
              <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-gray-600">
                  {filteredAndSortedCouncilors.length} vereador(es) encontrado(s)
                </p>
                {(searchTerm || partidoFilter) && (
                  <Button
                    variant="link"
                    size="sm"
                    onClick={() => {
                      setSearchTerm('');
                      setPartidoFilter('');
                    }}
                    className="h-auto p-0 text-[#0B663C]"
                  >
                    Limpar filtros
                  </Button>
                )}
              </div>

              {isLoading ? (
                <div className="flex justify-center py-20">
                  <Loader2 className="h-8 w-8 text-[#0B663C] animate-spin" />
                </div>
              ) : error ? (
                <div className="text-center py-20">
                  <p className="text-red-500 mb-4">Ocorreu um erro ao carregar os vereadores.</p>
                  <Button onClick={() => window.location.reload()} variant="outline">
                    Tentar novamente
                  </Button>
                </div>
              ) : filteredAndSortedCouncilors.length > 0 ? (
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
                  {filteredAndSortedCouncilors.map((councilor) => (
                    <CouncilorCard key={councilor.id} councilor={councilor} />
                  ))}
                </div>
              ) : (
                <div className="text-center py-20">
                  <p className="text-gray-500">Nenhum vereador encontrado.</p>
                </div>
              )}

              <div className="mt-12 text-center">
                <p className="text-gray-600 mb-4">
                  Conheça os vereadores que trabalham em prol do desenvolvimento de nossa cidade.
                </p>
                <Link href="/" className="text-[#0B663C] hover:underline inline-flex items-center">
                  <ChevronRight className="h-4 w-4 mr-1 rotate-180" />
                  Voltar para página inicial
                </Link>
              </div>
            </main>

            <aside className="order-1 lg:order-1 lg:sticky lg:top-24">
              <div className="rounded-lg bg-white p-6 shadow-sm">
                <h2 className="mb-5 text-lg font-semibold text-gray-900">Buscar vereadores</h2>
                <div className="space-y-5">
                  <div className="space-y-2">
                    <label htmlFor="councilor-search" className="text-sm font-medium text-gray-700">Nome ou ocupação</label>
                    <div className="relative">
                      <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
                      <Input
                        id="councilor-search"
                        placeholder="Digite para pesquisar..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="pl-9"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <span className="text-sm font-medium text-gray-700">Partido</span>
                    <Select value={partidoFilter || "all"} onValueChange={(value) => setPartidoFilter(value === "all" ? "" : value)}>
                      <SelectTrigger className="w-full" aria-label="Filtrar por partido">
                        <Filter className="h-4 w-4 mr-2" />
                        <SelectValue placeholder="Filtrar por partido" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Todos os partidos</SelectItem>
                        {uniquePartidos.map((partido) => (
                          <SelectItem key={partido} value={partido}>{partido}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="flex items-center justify-between gap-3 border-t pt-4">
                    <span className="text-sm text-gray-600">Ordenar por nome</span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')}
                      className="flex items-center gap-2"
                      aria-label={`Ordenar de ${sortOrder === 'asc' ? 'Z a A' : 'A a Z'}`}
                    >
                      {sortOrder === 'asc' ? <SortAsc className="h-4 w-4" /> : <SortDesc className="h-4 w-4" />}
                      A-Z
                    </Button>
                  </div>
                </div>
              </div>
            </aside>
          </div>
        </div>
      </section>
    </>
  );
}