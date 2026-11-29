import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { 
  Users, 
  Calendar, 
  Building2, 
  Crown, 
  UserCheck, 
  FileText,
  Mail,
  MapPin,
  CheckCircle2,
  Clock
} from 'lucide-react';
import { Board } from '@shared/schema';
import { formatDate } from '@/lib/utils';
import PublicPageHero from '@/components/public/PublicPageHero';

interface BoardWithStatus extends Board {
  isActive: boolean;
}

const MesaDiretoraPage = () => {
  const { data: boards = [], isLoading, error } = useQuery<BoardWithStatus[]>({
    queryKey: ['/api/public/boards'],
  });

  const roleOrder: Record<string, number> = {
    'Presidente': 1,
    '1º Vice-Presidente': 2,
    '2º Vice-Presidente': 3,
    'Vice-Presidente': 3,
    '1º Secretário(a)': 4,
    '2º Secretário(a)': 5,
  };

  const getRoleIcon = (role: string) => {
    if (role === 'Presidente') return <Crown className="h-5 w-5 text-yellow-600" />;
    if (role.includes('Vice')) return <UserCheck className="h-5 w-5 text-[#0B663C]" />;
    if (role.includes('Secretário')) return <FileText className="h-5 w-5 text-green-600" />;
    return <Users className="h-5 w-5 text-gray-600" />;
  };

  const getRoleBadgeColor = (role: string) => {
    if (role === 'Presidente') return 'bg-yellow-100 text-yellow-800 border-yellow-300';
    if (role.includes('Vice')) return 'bg-green-100 text-[#0B663C] border-green-300';
    if (role.includes('Secretário')) return 'bg-green-100 text-green-800 border-green-300';
    return 'bg-gray-100 text-gray-800 border-gray-300';
  };

  const sortMembers = (members: any[]) => {
    return [...members].sort((a, b) => {
      const orderA = roleOrder[a.role] || 999;
      const orderB = roleOrder[b.role] || 999;
      return orderA - orderB;
    });
  };

  const getAvatarUrl = (url: string | null | undefined) => {
    if (!url) return '';
    if (url.startsWith('/public-objects/')) return url;
    if (url.startsWith('public/')) return `/public-objects/${url}`;
    return url;
  };

  if (isLoading) {
    return (
      <>
        <PublicPageHero
          title="Mesa Diretora"
          description="Conheça os vereadores que conduzem os trabalhos legislativos e acompanhe a composição e as responsabilidades da Mesa Diretora."
          eyebrow="Organização legislativa"
        />
        <div className="mx-auto max-w-7xl px-4 py-8">
          <div className="space-y-6">
            {[...Array(2)].map((_, i) => (
              <div key={i} className="h-64 bg-gray-200 rounded animate-pulse"></div>
            ))}
          </div>
        </div>
      </>
    );
  }

  if (error || boards.length === 0) {
    return (
      <>
        <PublicPageHero
          title="Mesa Diretora"
          description="Conheça os vereadores que conduzem os trabalhos legislativos e acompanhe a composição e as responsabilidades da Mesa Diretora."
          eyebrow="Organização legislativa"
        />
        <div className="mx-auto max-w-7xl px-4 py-8">
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-12">
              <Building2 className="h-12 w-12 text-gray-400 mb-4" />
              <p className="text-gray-600 text-center text-lg">
                Nenhuma Mesa Diretora cadastrada no momento.
              </p>
            </CardContent>
          </Card>
        </div>
      </>
    );
  }

  return (
    <>
      <PublicPageHero
        title="Mesa Diretora"
        description="Conheça os vereadores que conduzem os trabalhos legislativos e acompanhe a composição e as responsabilidades da Mesa Diretora."
        eyebrow="Organização legislativa"
      />
      <div className="mx-auto max-w-7xl px-4 py-8">
        <div className="space-y-10">
          {boards.map((board) => {
            const sortedMembers = board.members ? sortMembers(board.members) : [];
            const presidente = sortedMembers.find(m => m.role === 'Presidente');

            return (
              <Card 
                key={board.id} 
                className={`overflow-hidden ${board.isActive ? 'border-2 border-green-500 shadow-lg' : 'opacity-90'}`}
              >
                <CardHeader className={`${board.isActive ? 'bg-gradient-to-r from-green-50 to-emerald-50 border-b border-green-200' : 'bg-gradient-to-r from-gray-50 to-slate-50 border-b border-gray-200'}`}>
                  <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                    <div>
                      <CardTitle className="text-2xl flex items-center gap-3">
                        <Building2 className={`h-6 w-6 ${board.isActive ? 'text-green-600' : 'text-gray-500'}`} />
                        {board.name}
                      </CardTitle>
                      <div className="flex items-center gap-2 mt-2 text-sm text-gray-600">
                        <Calendar className="h-4 w-4" />
                        <span>{formatDate(board.startDate)} até {formatDate(board.endDate)}</span>
                        {board.legislature && (
                          <>
                            <span className="mx-1">|</span>
                            <span>{(board.legislature as any).name || ''}</span>
                          </>
                        )}
                      </div>
                      {board.description && (
                        <p className="text-gray-600 mt-2">{board.description}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-3">
                      {board.isActive ? (
                        <Badge className="bg-green-100 text-green-800 border border-green-300 px-4 py-1.5 text-sm font-semibold">
                          <CheckCircle2 className="h-4 w-4 mr-1.5" />
                          Ativa
                        </Badge>
                      ) : (
                        <Badge className="bg-gray-100 text-gray-600 border border-gray-300 px-4 py-1.5 text-sm">
                          <Clock className="h-4 w-4 mr-1.5" />
                          Encerrada
                        </Badge>
                      )}
                      <Badge variant="outline" className="px-3 py-1.5">
                        <Users className="h-4 w-4 mr-1.5" />
                        {sortedMembers.length} {sortedMembers.length === 1 ? 'membro' : 'membros'}
                      </Badge>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="p-6">
                  {sortedMembers.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                      {sortedMembers.map((member) => (
                        <Card 
                          key={`${member.boardId}-${member.userId}-${member.role}`} 
                          className={`hover:shadow-md transition-shadow ${member.role === 'Presidente' ? 'md:col-span-2 lg:col-span-1 border-yellow-200 bg-yellow-50/30' : ''}`}
                        >
                          <CardContent className="p-5">
                            <div className="flex items-center gap-4">
                              <Avatar className={`${member.role === 'Presidente' ? 'h-20 w-20' : 'h-16 w-16'} ring-2 ${member.role === 'Presidente' ? 'ring-yellow-300' : 'ring-gray-200'}`}>
                                <AvatarImage 
                                  src={getAvatarUrl(member.user?.profileImageUrl)} 
                                  alt={member.user?.name || 'Vereador(a)'}
                                />
                                <AvatarFallback className="bg-green-100 text-[#0B663C] text-lg font-semibold">
                                  {member.user?.name ? member.user.name.split(' ').map((n: string) => n[0]).join('').substring(0, 2).toUpperCase() : 'V'}
                                </AvatarFallback>
                              </Avatar>
                              
                              <div className="flex-1 min-w-0">
                                <h3 className="text-base font-semibold text-gray-900 truncate">
                                  {member.user?.name || 'Nome não disponível'}
                                </h3>
                                <Badge className={`${getRoleBadgeColor(member.role)} border mt-1`}>
                                  <span className="flex items-center gap-1">
                                    {getRoleIcon(member.role)}
                                    {member.role}
                                  </span>
                                </Badge>
                                
                                {member.user?.partido && (
                                  <div className="mt-2">
                                    <Badge variant="outline" className="text-xs">
                                      {member.user.partido}
                                    </Badge>
                                  </div>
                                )}

                                {member.user?.email && (
                                  <div className="flex items-center gap-1.5 mt-2 text-xs text-gray-500">
                                    <Mail className="h-3 w-3" />
                                    <a 
                                      href={`mailto:${member.user.email}`}
                                      className="text-[#0B663C] hover:underline truncate"
                                    >
                                      {member.user.email}
                                    </a>
                                  </div>
                                )}
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-8 text-gray-500">
                      <Users className="h-10 w-10 mx-auto mb-2 text-gray-300" />
                      <p>Nenhum membro cadastrado nesta Mesa Diretora</p>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>

        <Card className="mt-10">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-[#0B663C]" />
              Sobre a Mesa Diretora
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-gray-700 leading-relaxed mb-6">
              A Mesa Diretora é o órgão colegiado responsável pela direção dos trabalhos legislativos 
              e pelos serviços administrativos da Câmara Municipal. É composta por Presidente, 
              Vice-Presidente, 1º Secretário(a) e 2º Secretário(a), eleitos entre os vereadores 
              para um mandato de dois anos.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="text-center p-4 bg-yellow-50 rounded-lg border border-yellow-200">
                <Crown className="h-8 w-8 text-yellow-600 mx-auto mb-2" />
                <h4 className="font-semibold text-yellow-800">Presidente</h4>
                <p className="text-sm text-yellow-700 mt-1">
                  Dirige as sessões e representa a Câmara
                </p>
              </div>

              <div className="text-center p-4 bg-green-50 rounded-lg border border-green-200">
                <UserCheck className="h-8 w-8 text-[#0B663C] mx-auto mb-2" />
                <h4 className="font-semibold text-[#0B663C]">Vice-Presidente</h4>
                <p className="text-sm text-green-800 mt-1">
                  Substitui o Presidente em sua ausência
                </p>
              </div>

              <div className="text-center p-4 bg-green-50 rounded-lg border border-green-200">
                <FileText className="h-8 w-8 text-green-600 mx-auto mb-2" />
                <h4 className="font-semibold text-green-800">1º Secretário(a)</h4>
                <p className="text-sm text-green-700 mt-1">
                  Responsável pelas atas e correspondências
                </p>
              </div>

              <div className="text-center p-4 bg-green-50 rounded-lg border border-green-200">
                <FileText className="h-8 w-8 text-green-600 mx-auto mb-2" />
                <h4 className="font-semibold text-green-800">2º Secretário(a)</h4>
                <p className="text-sm text-green-700 mt-1">
                  Auxilia nas funções secretariais
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </>
  );
};

export default MesaDiretoraPage;
