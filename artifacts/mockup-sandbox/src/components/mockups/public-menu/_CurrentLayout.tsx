import React, { useState, useEffect } from 'react';
import { Link, useLocation } from './_stubs';
import { ServiceRatingWidget } from './_stubs';
import { Helmet } from './_stubs';
const logoPath = '/__mockup/images/public-menu-logo.jpg';
import { useQuery } from './_stubs';
import { 
  Search, 
  Menu, 
  X, 
  Sun, 
  Moon, 
  ChevronDown, 
  Facebook, 
  Twitter, 
  Instagram, 
  Youtube,
  Zap,
  Cloud,
  CloudRain,
  CloudSun,
  Snowflake,
  Volume2,
  VolumeX,
  FileText,
  Calendar,
  Users,
  Building,
  Phone,
  Bell,
  BarChart3,
  Link2,
  Shield,
  HelpCircle,
  DollarSign,
  Eye,
  Archive,
  Lightbulb,
  Scale,
  ScrollText,
  BookOpen,
  ExternalLink,
  Edit3,
  FileEdit,
  Gavel,
  Folder,
  History,
  Archive as ArchiveIcon,
  Clock,
  MessageSquareText
} from 'lucide-react';
import { Button } from './_ui/button';
import { Input } from './_ui/input';
import { SearchButton } from './_stubs';
import { AccessibilityWidget } from './_stubs';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from './_ui/dropdown-menu';
import { 
  Sheet, 
  SheetContent, 
  SheetTrigger,
  SheetClose
} from './_ui/sheet';

interface PublicLayoutProps {
  children: React.ReactNode;
}

export default function PublicLayout({ children }: PublicLayoutProps) {
  const [location] = useLocation();
  const accessibilityClassName = location === '/ouvidoria'
    ? 'at-page-accessibility'
    : location.startsWith('/ouvidoria/nova/') || location === '/ouvidoria/consultar'
      ? 'at-form-accessibility'
      : undefined;

  // Verificar se estamos na página inicial
  const isHomePage = location === '/' || location === '/public';
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [isHighContrast, setIsHighContrast] = useState(false);
  const [fontSize, setFontSize] = useState(16);
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMenuHidden, setIsMenuHidden] = useState(false);
  const [lastScrollY, setLastScrollY] = useState(0);
  const [isMuted, setIsMuted] = useState(true);
  const [openDropdowns, setOpenDropdowns] = useState<Record<string, boolean>>({'Atividades Legislativas': true});

  // Buscar dados meteorológicos da API
  const { data: weather } = useQuery({
    queryKey: ['/api/weather/current'],
    refetchInterval: 10 * 60 * 1000, // Atualizar a cada 10 minutos
    staleTime: 5 * 60 * 1000, // Considerar stale após 5 minutos
  });

  // Buscar último evento cadastrado em tempo real - apenas na página inicial
  const { data: latestEvent } = useQuery({
    queryKey: ['/api/public/events/latest'],
    refetchInterval: isHomePage ? 30 * 1000 : false, // Atualizar apenas na página inicial
    staleTime: 15 * 1000, // Considerar stale após 15 segundos
    enabled: isHomePage, // Executar query apenas na página inicial
  });


  // Mapear ícones do clima para componentes Lucide
  const getWeatherIcon = (iconName: string) => {
    const iconMap: { [key: string]: any } = {
      'sun': Sun,
      'cloud-sun': CloudSun,
      'cloud': Cloud,
      'cloud-drizzle': CloudRain,
      'cloud-rain': CloudRain,
      'snowflake': Snowflake,
      'zap': Zap
    };
    return iconMap[iconName] || Cloud;
  };

  // Detectar quando o usuário rola a página para aplicar o efeito do menu fixo e auto-hide
  useEffect(() => {
    const handleScroll = () => {
      const currentScrollY = window.scrollY;

      // Determinar se rolou para baixo (>100px) para aplicar efeito glass
      if (currentScrollY > 100) {
        setIsScrolled(true);
      } else {
        setIsScrolled(false);
      }

      // Auto-hide do menu flutuante - esconder componentes assim que usuário rolar mais de 10px
      if (currentScrollY > 10) {
        // Esconder componentes flutuantes imediatamente após rolar 10px
        setIsMenuHidden(true);
      } else {
        // No topo da página (0-10px) - sempre mostrar componentes
        setIsMenuHidden(false);
      }

      setLastScrollY(currentScrollY);
    };

    window.addEventListener('scroll', handleScroll);

    // Limpar o event listener quando o componente for desmontado
    return () => {
      window.removeEventListener('scroll', handleScroll);
    };
  }, [lastScrollY]);

  // Opções para configurações de acessibilidade
  const toggleDarkMode = () => {
    const newDarkMode = !isDarkMode;
    setIsDarkMode(newDarkMode);
    if (newDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  };

  const toggleHighContrast = () => {
    const newHighContrast = !isHighContrast;
    setIsHighContrast(newHighContrast);
    if (newHighContrast) {
      document.documentElement.classList.add('high-contrast');
    } else {
      document.documentElement.classList.remove('high-contrast');
    }
  };

  const increaseFontSize = () => {
    if (fontSize < 24) {
      setFontSize(fontSize + 2);
      document.documentElement.style.fontSize = `${fontSize + 2}px`;
    }
  };

  const decreaseFontSize = () => {
    if (fontSize > 12) {
      setFontSize(fontSize - 2);
      document.documentElement.style.fontSize = `${fontSize - 2}px`;
    }
  };

  const resetFontSize = () => {
    setFontSize(16);
    document.documentElement.style.fontSize = '16px';
  };

  const handleToggleDropdown = (menuName: string, open: boolean) => {
    setOpenDropdowns(prev => ({ ...prev, [menuName]: open }));
  };

  // Serviços de acesso rápido para o menu hambúrguer
  const quickServices = [
    { name: 'Documentos', href: '/documentos', icon: FileText },
    { name: 'Eventos', href: '/eventos', icon: Calendar },
    { name: 'Vereadores', href: '/vereadores', icon: Users },
    { name: 'Mesa Diretora', href: '/mesa-diretora', icon: Building },
    { name: 'Ouvidoria', href: '/ouvidoria', icon: Shield },
    { name: 'Contato', href: '/contato', icon: Phone },
  ];

  // Links do menu principal
  const mainMenuLinks = [
    { name: 'Início', href: '/' },
    { name: 'Vereadores',
     href: '/vereadores',
    submenu: [
      { name: 'Mesa Diretora', href: '/mesa-diretora', external: false },
      { name: 'Comissões', href: '/comissoes', external: false },
      { name: 'Vereadores', href: '/vereadores?tipo=Vereador', external: false }
    ]},    
    { 
      name: 'Atividades Legislativas',
      href: '/atividades',
      megaMenu: [
        {
          category: 'Proposições e Documentos',
          items: [
            {
              name: 'Indicações', 
              description: 'Sugestões dos vereadores ao poder executivo',
              href: '/atividades?tipo=Indicação',
              external: false,
              icon: Lightbulb
            },
            {
              name: 'Requerimentos', 
              description: 'Solicitações de informações e providências',
              href: '/atividades?tipo=Requerimento',
              external: false,
              icon: FileText
            },
            {
              name: 'Moção', 
              description: 'Manifestações do poder legislativo',
              href: '/atividades?tipo=Moção',
              external: false,
              icon: Scale
            },
            {
              name: 'Pauta', 
              description: 'Ordem do dia das sessões legislativas',
              href: '/atividades?tipo=Pauta',
              external: false,
              icon: ScrollText
            },
            {
              name: 'Documentos', 
              description: 'Documentos oficiais e atas',
              href: '/documentos',
              external: false,
              icon: Folder
            }
          ]
        },
        {
          category: 'Projetos e Legislação',
          items: [
            {
              name: 'Projeto de Lei', 
              description: 'Propostas de criação ou alteração de leis',
              href: '/atividades?tipo=Projeto%20de%20Lei',
              external: false,
              icon: Edit3
            },
            {
              name: 'Projeto de Resolução', 
              description: 'Regulamentações internas da câmara',
              href: '/atividades?tipo=Projeto%20de%20Resolução',
              external: false,
              icon: FileEdit
            },
            {
              name: 'Projeto de Decreto Legislativo', 
              description: 'Atos do poder legislativo com força de lei',
              href: '/atividades?tipo=Projeto%20de%20Decreto%20Legislativo',
              external: false,
              icon: Gavel
            },
            {
              name: 'Projeto de Decreto', 
              description: 'Decretos propostos pelo poder legislativo',
              href: '/atividades?tipo=Projeto%20de%20Decreto',
              external: false,
              icon: FileText
            },            
            {
              name: 'Sessões Legislativas', 
              description: 'Acompanhe as reuniões do legislativo',
              href: '/sessoes',
              external: false,
              icon: Calendar
            },
            { 
              name: 'Leis', 
              description: 'Consulta ao acervo de leis do município',
              href: 'https://cespro.com.br/visualizarLegislacao.php?cdMunicipio=3031',
              external: true,
              icon: ExternalLink
            }
          ]
        },
        {
          category: 'Exercícios Anteriores',
          items: [
            {
              name: 'Transparência', 
                description: 'Portal da Transparência do legislativo',
                href: 'https://cidadesmg.com.br/portaltransparencia/faces/user/portal.xhtml?Param=CamEspinosa',
                external: true,
                icon: Calendar
            }
          ]
        }
      ]
    },
    { 
      name: 'Transparência', 
      href: '/transparencia',      
      megaMenu: [
        {
          category: 'Informações Financeiras',
          items: [
            { 
              name: 'Licitações', 
              description: 'Processos licitatórios realizados pela câmara',
              href: 'https://cmespinosa.cidadesmg.com.br/portaltransparencia/publica/licitacoesContratacoesECompras/licitacoes/licitacoes.xhtml',
              external: true,
              icon: FileText
            },
            {
              name: 'Contratos', 
              description: 'Contratos firmados e vigentes',
              href: 'https://cmespinosa.cidadesmg.com.br/portaltransparencia/publica/licitacoesContratacoesECompras/contratosEAtas/contratosEAtas.xhtml?tipoContrato=1',
              external: true,
              icon: Archive
            },
            {
              name: 'Balancetes', 
              description: 'Relatórios financeiros e balancetes mensais',
              href: 'https://cmespinosa.cidadesmg.com.br/portaltransparencia/publica/execucaoOrcamentaria/despesa/despesa.xhtml',
              external: true,
              icon: BarChart3
            },
            { 
              name: 'Prestação de Contas', 
              description: 'Demonstrativos contábeis e financeiros',
              href: 'https://cmespinosa.cidadesmg.com.br/portaltransparencia/publica/planejamentoEPrestacaoDeContas/prestacaoDeContas/prestacaoDeContas.xhtml;jsessionid=xgG-ssnEimzXvhm0wVk5vAWvBmszZLXsMK6aolqk.transp',
              external: true,
              icon: DollarSign
            },
            {
              name: 'Controle Interno', 
              description: 'Documentos de auditoria e controle interno',
              href: '/documentos?tipo=Controle%20Interno',
              external: false,
              icon: Shield
            }
          ]
        },
        {
          category: 'Estrutura e Recursos',
          items: [
            { 
              name: 'Radar da Transparência', 
              description: 'Avaliação da transparência municipal',
              href: 'https://radardatransparencia.atricon.org.br/',
              external: true,
              icon: Eye
            },
            {
              name: 'Estrutura Organizacional',
              description: 'Organograma e estrutura da câmara',
              href: 'https://cmespinosa.cidadesmg.com.br/portaltransparencia/publica/estruturaOrganizacional/estruturaOrganizacional.xhtml;jsessionid=xgG-ssnEimzXvhm0wVk5vAWvBmszZLXsMK6aolqk.transp',
              external: true,
              icon: Building
            },
            { 
              name: 'Recursos Humanos', 
              description: 'Informações sobre servidores e folha',
              href: 'https://cmespinosa.cidadesmg.com.br/portaltransparencia/publica/recursosHumanos/recursosHumanos.xhtml;jsessionid=xgG-ssnEimzXvhm0wVk5vAWvBmszZLXsMK6aolqk.transp',
              external: true,
              icon: Users
            },
            {
              name: 'Perguntas e Respostas',
              description: 'Esclarecimentos sobre transparência',
              href: 'https://cmespinosa.cidadesmg.com.br/portaltransparencia/publica/perguntasERespostas/perguntasERespostas.xhtml;jsessionid=xgG-ssnEimzXvhm0wVk5vAWvBmszZLXsMK6aolqk.transp',
              external: true,
              icon: HelpCircle
            }
          ]
        }
      ]
    },
    { name: 'Ouvidoria', href: '/ouvidoria' },
    { name: 'Contato', href: '/contato'

    },
  ];


  return (
    <div className={`min-h-screen flex flex-col ${isDarkMode ? 'dark bg-slate-900 text-white' : 'bg-white'} ${isHighContrast ? 'high-contrast' : ''}`}>
      <Helmet>
        <title>Câmara de Espinosa - Poder Legislativo</title>
        <meta name="description" content="Portal público do Sistema Legislativo Municipal. Acesse informações sobre vereadores, documentos, atividades legislativas e mais." />
      </Helmet>

      {/* Top bar com opções de acessibilidade e redes sociais */}
      <div className="w-full py-3 px-4 text-white text-sm bg-blue-950">
        <div className="max-w-7xl mx-auto flex flex-wrap justify-between items-center">
          <div className="flex items-center space-x-6">
            <div className="flex items-center space-x-2">         


            </div>
            <button 
              onClick={resetFontSize} 
              className="p-1 rounded-md hover:opacity-80 text-xs bg-blue-700" 

              aria-label="Resetar fonte"
            >Webmail            </button>
            <div className="flex-shrink-0">
              <SearchButton />
            </div>
          </div>


          <div className="flex items-center space-x-4 mt-2 sm:mt-0">
            <div className="flex items-center space-x-2">
              {weather && typeof weather === 'object' && 'temperature' in weather ? (
                <>
                  {React.createElement(getWeatherIcon((weather as any).icon || 'cloud'), { size: 16 })}
                  <span>{(weather as any).temperature}°C</span>
                  <span className="hidden sm:inline">{(weather as any).weatherDescription || ''}</span>
                </>
              ) : (
                <>
                  <Cloud size={16} />
                  <span>--°C</span>
                  <span className="hidden sm:inline">Carregando...</span>
                </>
              )}
            </div>
            <div className="flex items-center space-x-2">
              <a href="facebook.com/share/172gBRcpiS/" target="_blank" rel="noopener noreferrer" aria-label="Facebook">
                <Facebook size={16} />
              </a>              
              <a href="https://www.instagram.com/camaramunicipaldeespinosa" target="_blank" rel="noopener noreferrer" aria-label="Instagram">
                <Instagram size={16} />
              </a>
              <a href="https://www.youtube.com/@TVC%C3%A2maraMunicipalEsp" target="_blank" rel="noopener noreferrer" aria-label="Youtube">
                <Youtube size={16} />
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Header principal com vídeo de background */}
      <div className="relative">


        {/* Header/Navbar com efeito glass */}
        <header 
          className={`w-full py-4 px-4 z-30 ${
            isScrolled 
              ? 'fixed top-0 left-0 right-0 backdrop-blur-md bg-white/80 dark:bg-slate-900/80 shadow-lg transition-all duration-300 ease-in-out' 
              : location === '/public' 
                ? 'absolute top-0 left-0 right-0 backdrop-blur-md bg-transparent'
                : `relative ${isDarkMode ? 'bg-slate-800' : 'bg-white shadow'}`
          }`}
        >
          <div className="max-w-7xl mx-auto px-4">
            <div className="flex justify-between items-center">

              {/* Logo */}
              <Link href="/">
                <button className="flex items-center space-x-3">
                  <img 
                    src={logoPath} 
                    alt="Câmara Municipal de Espinosa-MG" 
                    className="h-20 w-20 object-contain"
                  />
                  <div className="hidden sm:block">
                    <h1 className="text-2xl
 font-bold">
                      <span className="text-blue-900">Câmara Municipal de Espinosa</span>
                    </h1>
                    <h2 className="text-base font-medium text-blue-950">
                      O Legislativo mais próximo de você
                    </h2>                   

                  </div>
                </button>
              </Link>

              {/* Lado direito: menu flutuante e hambúrguer */}
              <div className="flex items-center space-x-4">
                {/* Menu flutuante - visível em desktop */}
                <div className={`hidden lg:flex transition-transform duration-300 ease-in-out ${
                  isMenuHidden ? 'opacity-70 scale-95' : 'opacity-100 scale-100'
                }`}>
                  <nav className="flex items-center justify-center">
                    <div className="bg-white/95 backdrop-blur-lg rounded-full px-4 py-2 shadow-lg border border-gray-200/30 dark:bg-slate-800/95 dark:border-slate-700/30">
                      <div className="flex items-center space-x-1">
                        {mainMenuLinks.map((link) => (
                          link.megaMenu ? (
                            // MegaMenu especial para Transparência e Atividades Legislativas
                            <DropdownMenu key={link.name} open={openDropdowns[link.name] || false} onOpenChange={(open) => handleToggleDropdown(link.name, open)}>
                              <DropdownMenuTrigger asChild>
                                <button className={`px-3 py-1.5 rounded-full text-xm font-medium transition-all duration-300 cursor-pointer flex items-center ${
                                  location === link.href 
                                    ? 'bg-blue-600 text-white shadow-lg transform scale-105' 
                                    : 'text-gray-700 hover:bg-blue-50 hover:text-blue-600 dark:text-gray-300 dark:hover:bg-slate-700'
                                }`}>
                                  {link.name}
                                  <ChevronDown size={12} className={`ml-1 transition-transform ${openDropdowns[link.name] ? 'rotate-180' : ''}`} />
                                </button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent 
                                className={`${isDarkMode ? "bg-slate-800 text-white border-slate-700" : "bg-white"} shadow-2xl border-0 rounded-xl p-6 w-[800px]`}
                              >
                                <div className="grid grid-cols-3 gap-4">
                                  {link.megaMenu?.map((column, index) => (
                                    <div key={index}>
                                      <h3 className={`text-sm font-semibold mb-4 ${isDarkMode ? 'text-white' : 'text-gray-900'}`}>
                                        {column.category}
                                      </h3>
                                      <div className="space-y-3">
                                        {column.items.map((item) => (
                                          <DropdownMenuItem key={item.name} asChild>
                                            {item.external ? (
                                              <a 
                                                href={item.href}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className={`flex items-start space-x-3 p-3 rounded-lg transition-colors cursor-pointer ${
                                                  isDarkMode 
                                                    ? 'hover:bg-slate-700' 
                                                    : 'hover:bg-gray-50'
                                                }`}
                                              >
                                                <div className={`flex-shrink-0 w-9 h-9 rounded-lg flex items-center justify-center ${
                                                  isDarkMode ? 'bg-slate-600' : 'bg-blue-100'
                                                }`}>
                                                  {React.createElement(item.icon, { 
                                                    size: 18, 
                                                    className: isDarkMode ? 'text-blue-400' : 'text-blue-600' 
                                                  })}
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                  <p className={`text-sm font-medium ${isDarkMode ? 'text-white' : 'text-gray-900'}`}>
                                                    {item.name}
                                                  </p>
                                                  <p className={`text-xs mt-1 ${isDarkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                                                    {item.description}
                                                  </p>
                                                </div>
                                              </a>
                                            ) : (
                                              <Link href={item.href}>
                                                <button className={`flex items-start space-x-3 p-3 rounded-lg transition-colors cursor-pointer w-full text-left ${
                                                  isDarkMode 
                                                    ? 'hover:bg-slate-700' 
                                                    : 'hover:bg-gray-50'
                                                }`}>
                                                  <div className={`flex-shrink-0 w-9 h-9 rounded-lg flex items-center justify-center ${
                                                    isDarkMode ? 'bg-slate-600' : 'bg-blue-100'
                                                  }`}>
                                                    {React.createElement(item.icon, { 
                                                      size: 18, 
                                                      className: isDarkMode ? 'text-blue-400' : 'text-blue-600' 
                                                    })}
                                                  </div>
                                                  <div className="flex-1 min-w-0">
                                                    <p className={`text-sm font-medium ${isDarkMode ? 'text-white' : 'text-gray-900'}`}>
                                                      {item.name}
                                                    </p>
                                                    <p className={`text-xs mt-1 ${isDarkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                                                      {item.description}
                                                    </p>
                                                  </div>
                                                </button>
                                              </Link>
                                            )}
                                          </DropdownMenuItem>
                                        ))}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          ) : link.submenu ? (
                            // Menu dropdown normal para outros itens
                            <DropdownMenu key={link.name} open={openDropdowns[link.name] || false} onOpenChange={(open) => handleToggleDropdown(link.name, open)}>
                              <DropdownMenuTrigger asChild>
                                <button className={`px-3 py-1.5 rounded-full text-xm font-medium transition-all duration-300 cursor-pointer flex items-center ${
                                  location === link.href 
                                    ? 'bg-blue-600 text-white shadow-lg transform scale-105' 
                                    : 'text-gray-700 hover:bg-blue-50 hover:text-blue-600 dark:text-gray-300 dark:hover:bg-slate-700'
                                }`}>
                                  {link.name}
                                  <ChevronDown size={12} className={`ml-1 transition-transform ${openDropdowns[link.name] ? 'rotate-180' : ''}`} />
                                </button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent 
                                className={`${isDarkMode ? "bg-slate-800 text-white border-slate-700" : "bg-white"} shadow-2xl border-0 rounded-xl p-2`}
                              >
                                {link.submenu?.map((subItem) => (
                                  subItem.external ? (
                                    <DropdownMenuItem key={subItem.name} asChild>
                                      <a 
                                        href={subItem.href}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className={`block px-4 py-2 rounded-lg text-sm transition-colors cursor-pointer ${
                                          isDarkMode 
                                            ? 'hover:bg-slate-700 text-gray-300' 
                                            : 'hover:bg-blue-50 text-gray-700'
                                        }`}
                                      >
                                        {subItem.name}
                                      </a>
                                    </DropdownMenuItem>
                                  ) : (
                                    <DropdownMenuItem key={subItem.name} asChild>
                                      <Link href={subItem.href}>
                                        <button className={`block px-4 py-2 rounded-lg text-sm transition-colors cursor-pointer w-full text-left ${
                                          isDarkMode 
                                            ? 'hover:bg-slate-700 text-gray-300' 
                                            : 'hover:bg-blue-50 text-gray-700'
                                        }`}>
                                          {subItem.name}
                                        </button>
                                      </Link>
                                    </DropdownMenuItem>
                                  )
                                ))}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          ) : (
                            <Link key={link.href} href={link.href}>
                              <button className={`px-3 py-1.5 rounded-full text-xm font-medium transition-all duration-300 cursor-pointer ${
                                location === link.href 
                                  ? 'bg-blue-800 text-white shadow-lg transform scale-105' 
                                  : 'text-gray-700 hover:bg-blue-50 hover:text-blue-600 dark:text-gray-300 dark:hover:bg-slate-700'
                              }`}>
                                {link.name}
                              </button>
                            </Link>
                          )
                        ))}
                      </div>
                    </div>
                  </nav>
                </div>

                {/* Menu hambúrguer secundário para desktop */}
                <div className="hidden lg:flex">
                  <Sheet>
                    <SheetTrigger asChild>
                      <Button 
                        variant="ghost" 
                        size="icon" 
                        aria-label="Menu Secundário"
                        className={`rounded-full p-2 transition-colors ${
                          location === '/public' && !isScrolled 
                            ? "text-white hover:bg-white/20" 
                            : "text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-slate-700"
                        }`}
                      >
                        <Menu size={20} />
                      </Button>
                    </SheetTrigger>
                    <SheetContent side="right" className={`w-80 ${isDarkMode ? "bg-slate-800 text-white" : "bg-white"}`}>
                      <div className="flex flex-col h-full">
                        <div className="flex justify-between items-center pb-4 border-b">
                          <div className="text-xl font-bold">Menu Rápido</div>
                          <SheetClose asChild>
                            <Button variant="ghost" size="icon">
                              <X />
                            </Button>
                          </SheetClose>
                        </div>

                        {/* Serviços de acesso rápido */}
                        <div className="py-6">
                          <h3 className="font-semibold mb-4 text-lg">Acesso Rápido</h3>
                          <div className="grid grid-cols-2 gap-3">
                            {quickServices.map((service) => (
                              <Link key={service.href} href={service.href}>
                                <SheetClose asChild>
                                  <button className={`flex flex-col items-center p-4 rounded-lg border transition-colors w-full ${
                                    isDarkMode 
                                      ? 'border-slate-600 hover:bg-slate-700 text-gray-300' 
                                      : 'border-gray-200 hover:bg-gray-50 text-gray-700'
                                  }`}>
                                    <service.icon size={24} className="mb-2" />
                                    <span className="text-sm font-medium text-center ">{service.name}</span>
                                  </button>
                                </SheetClose>
                              </Link>
                            ))}
                          </div>
                        </div>

                        {/* Links úteis */}
                        <div className="py-4 border-t">
                          <h3 className="font-semibold mb-4 text-lg">Links Úteis</h3>
                          <div className="space-y-2">
                            <a 
                              href="https://cmespinosa.cidadesmg.com.br/portaltransparencia/index.xhtml" 
                              target="_blank" 
                              rel="noopener noreferrer"
                              className={`block p-3 rounded-lg transition-colors ${
                                isDarkMode 
                                  ? 'hover:bg-slate-700 text-gray-300' 
                                  : 'hover:bg-gray-50 text-gray-700'
                              }`}
                            >
                              Portal da Transparência
                            </a>
                            <a 
                              href="https://mail.hostinger.com" 
                              target="_blank" 
                              rel="noopener noreferrer"
                              className={`block p-3 rounded-lg transition-colors ${
                                isDarkMode 
                                  ? 'hover:bg-slate-700 text-gray-300' 
                                  : 'hover:bg-gray-50 text-gray-700'
                              }`}
                            >
                              Webmail
                            </a>
                            <Link href="/contato">
                              <SheetClose asChild>
                                <button className={`block p-3 rounded-lg transition-colors w-full text-left ${
                                  isDarkMode 
                                    ? 'hover:bg-slate-700 text-gray-300' 
                                    : 'hover:bg-gray-50 text-gray-700'
                                }`}>
                                  Ouvidoria/Contato
                                </button>
                              </SheetClose>
                            </Link>
                          </div>
                        </div>
                      </div>
                    </SheetContent>
                  </Sheet>
                </div>

                {/* Menu para dispositivos móveis */}
                <div className="lg:hidden flex items-center">
                  <Sheet>
                  <SheetTrigger asChild>
                    <Button 
                      variant="ghost" 
                      size="icon" 
                      aria-label="Menu"
                      className={location === '/public' && !isScrolled ? "text-white hover:bg-white/20" : ""}
                    >
                      <Menu />
                    </Button>
                  </SheetTrigger>
                  <SheetContent side="right" className={isDarkMode ? "bg-slate-800 text-white" : ""}>
                    <div className="flex flex-col h-full">
                      <div className="flex justify-between items-center pb-4 border-b">
                        <div className="text-xl font-bold">Menu</div>
                        <SheetClose asChild>
                          <Button variant="ghost" size="icon">
                            <X />
                          </Button>
                        </SheetClose>
                      </div>


                      {/* Barra de pesquisa para mobile */}
                      <div className="py-4">
                        <SearchButton />
                      </div>

                      <nav className="flex flex-col space-y-1 py-4">
                        {mainMenuLinks.map((link) => (
                          link.submenu ? (
                            <div key={link.name} className="space-y-1">
                              <Link href={link.href}>
                                <SheetClose asChild>
                                  <button className={`px-3 py-2 rounded-[10px] text-sm font-medium transition-colors cursor-pointer w-full text-left ${
                                    location === link.href 
                                      ? 'text-white' 
                                      : isDarkMode 
                                        ? 'text-gray-300 hover:bg-slate-700 hover:text-white' 
                                        : 'text-gray-700 hover:bg-gray-100'
                                  }`} style={location === link.href ? {backgroundColor: '#48654e'} : {}}>
                                    {link.name}
                                  </button>
                                </SheetClose>
                              </Link>
                              <div className="pl-4 space-y-1">
                                {link.submenu.map((subItem) => (
                                  subItem.external ? (
                                    <a 
                                      key={subItem.name}
                                      href={subItem.href}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className={`block px-3 py-2 rounded-[10px] text-sm font-medium transition-colors cursor-pointer ${
                                        isDarkMode 
                                          ? 'text-gray-400 hover:bg-slate-700 hover:text-white' 
                                          : 'text-gray-600 hover:bg-gray-100'
                                      }`}
                                    >
                                      {subItem.name}
                                    </a>
                                  ) : (
                                    <Link key={subItem.name} href={subItem.href}>
                                      <SheetClose asChild>
                                        <button className={`block px-3 py-2 rounded-[10px] text-sm font-medium transition-colors cursor-pointer w-full text-left ${
                                          isDarkMode 
                                            ? 'text-gray-400 hover:bg-slate-700 hover:text-white' 
                                            : 'text-gray-600 hover:bg-gray-100'
                                        }`}>
                                          {subItem.name}
                                        </button>
                                      </SheetClose>
                                    </Link>
                                  )
                                ))}
                              </div>
                            </div>
                          ) : (
                            <Link key={link.href} href={link.href}>
                              <SheetClose asChild>
                                <button className={`px-3 py-2 rounded-[10px] text-sm font-medium transition-colors cursor-pointer w-full text-left ${
                                  location === link.href 
                                    ? 'text-white' 
                                    : isDarkMode 
                                      ? 'text-gray-300 hover:bg-slate-700 hover:text-white' 
                                      : 'text-gray-700 hover:bg-gray-100'
                                }`} style={location === link.href ? {backgroundColor: '#48654e'} : {}}>
                                  {link.name}
                                </button>
                              </SheetClose>
                            </Link>
                          )
                        ))}
                      </nav>


                    </div>
                  </SheetContent>
                  </Sheet>
                </div>
              </div>
            </div>
          </div>
        </header>


      </div>

      {/* Componentes fixos responsivos */}
      {/* Desktop e Tablet (md+) */}
      <div className="hidden md:block fixed top-40 left-1/2 transform -translate-x-1/2 z-40 w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex justify-end">
          <div className={`flex items-center space-x-2 sm:space-x-3 transition-all duration-300 ease-in-out ${
            isMenuHidden ? 'translate-x-5 opacity-0' : 'translate-x-0 opacity-100'
          }`}>
            {/* Componente Último Evento - apenas na página inicial */}
            {isHomePage && (
              <div className="bg-gradient-to-r from-blue-50 to-emerald-50 dark:from-blue-900/20 dark:to-emerald-900/20 border border-blue-200/50 dark:border-blue-700/50 rounded-lg px-2 py-1.5 sm:px-3 sm:py-2 shadow-lg hover:shadow-xl transition-all duration-300 max-w-[180px] sm:max-w-[220px] lg:max-w-[250px]">
                <div className="flex items-center space-x-1.5 sm:space-x-2">
                  <div className="flex-shrink-0">
                    <div className="w-6 h-6 sm:w-7 sm:h-7 lg:w-8 lg:h-8 bg-blue-100 dark:bg-blue-800 rounded-full flex items-center justify-center">
                      <Calendar size={12} className="sm:w-3.5 sm:h-3.5 lg:w-4 lg:h-4 text-blue-600 dark:text-blue-400" />
                    </div>
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-xs font-semibold text-blue-800 dark:text-blue-200">
                      Último Evento
                    </h3>
                    {latestEvent && typeof latestEvent === 'object' && 'title' in latestEvent ? (
                      <Link href="/sessoes">
                        <div className="cursor-pointer group">
                          <p className="text-xs text-blue-700 dark:text-blue-300 group-hover:text-blue-900 dark:group-hover:text-blue-100 transition-colors truncate">
                            {(latestEvent as any).title}
                          </p>
                        </div>
                      </Link>
                    ) : (
                      <div className="text-xs text-blue-600 dark:text-blue-400">
                        Carregando...
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}


          </div>
        </div>
      </div>

      {/* Mobile (sm) */}
      <div className="md:hidden fixed top-24 right-2 z-40 space-y-2">
        <div className={`transition-all duration-300 ease-in-out ${
          isMenuHidden ? 'translate-x-5 opacity-0' : 'translate-x-0 opacity-100'
        }`}>
          {/* Componente Último Evento mobile - apenas na página inicial */}
          {isHomePage && (
            <div className="bg-gradient-to-r from-blue-50 to-emerald-50 dark:from-blue-900/20 dark:to-emerald-900/20 border border-green-200/50 dark:border-green-700/50 rounded-lg px-2 py-1.5 shadow-lg max-w-[160px] mb-2">
              <div className="flex items-center space-x-1.5">
                <div className="flex-shrink-0">
                  <div className="w-5 h-5 bg-green-100 dark:bg-green-800 rounded-full flex items-center justify-center">
                    <Calendar size={10} className="text-green-600 dark:text-green-400" />
                  </div>
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="text-xs font-semibold text-green-800 dark:text-green-200">
                    Último Evento
                  </h3>
                  {latestEvent && typeof latestEvent === 'object' && 'title' in latestEvent ? (
                    <Link href="/sessoes">
                      <div className="cursor-pointer group">
                        <p className="text-xs text-green-700 dark:text-green-300 group-hover:text-green-900 dark:group-hover:text-green-100 transition-colors truncate">
                          {(latestEvent as any).title}
                        </p>
                      </div>
                    </Link>
                  ) : (
                    <div className="text-xs text-green-600 dark:text-green-400">
                      Carregando...
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
          {/* Botão de busca mobile */}
          <SearchButton />
        </div>
      </div>

      {/* Widget de Acessibilidade */}
      <AccessibilityWidget className={accessibilityClassName} />

      {/* Conteúdo principal */}
      <main className="flex-1">
        {children}
      </main>

      {/* Widget de Avaliação de Serviço */}
      <ServiceRatingWidget />

      {/* Footer */}
      <footer className="w-full mt-8" style={{backgroundColor: 'bg-indigo-900'}}>
        {/* Header do Footer com ícone, redes sociais e botões */}
        <div className="w-full py-4 px-6 border-b border-blue-700/30 bg-indigo-900">
          <div className="max-w-7xl mx-auto flex flex-wrap justify-between items-center bg-indigo-900">
            {/* Logo/Ícone da Câmara */}
            <div className="flex items-center space-x-3">              
              <div className="hidden sm:block">
                <h3 className="text-white font-bold text-lg">Poder Legislativo</h3>
              </div>
            </div>

            {/* Redes Sociais */}
            <div className="flex flex-wrap items-center gap-3 max-w-full">
              <a href="https://facebook.com" target="_blank" rel="noopener noreferrer" 
                 className="text-white hover:text-green-300 transition-colors" aria-label="Facebook">
                <Facebook size={20} />
              </a>
              <a href="https://youtube.com" target="_blank" rel="noopener noreferrer" 
                 className="text-white hover:text-green-300 transition-colors" aria-label="YouTube">
                <Youtube size={20} />
              </a>
              <a href="https://instagram.com" target="_blank" rel="noopener noreferrer" 
                 className="text-white hover:text-green-300 transition-colors" aria-label="Instagram">
                <Instagram size={20} />
              </a>
              <span className="text-white font-medium mx-4">Portal da Transparência</span>

              {/* Botões de Acesso */}
              <div className="flex flex-wrap gap-2">
                <Button 
                  size="sm" 
                  className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 text-sm"
                  onClick={() => window.open('https://mail.hostinger.com', '_blank')}
                >
                  Acessar Webmail
                </Button>
                <Button 
                  size="sm" 
                  className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 text-sm"
                  onClick={() => window.open('/ouvidoria', '_self')}
                >
                  Ouvidoria
                </Button>
              </div>
            </div>
          </div>
        </div>

        {/* Conteúdo Principal do Footer */}
        <div className="w-full py-8 px-6 bg-indigo-900">
          <div className="max-w-7xl mx-auto">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">

              {/* Telefone */}
              <div className="bg-blue-800/30 rounded-lg p-4">
                <h4 className="text-white font-semibold text-sm mb-2">Telefone</h4>
                <p className="text-white text-xl font-bold">(38) 99147-0017
</p>
              </div>

              {/* Horário de Atendimento */}
              <div className="bg-blue-800/30 rounded-lg p-4">
                <h4 className="text-white font-semibold text-sm mb-2">Horário de atendimento</h4>
                <p className="text-white text-xl font-bold">07h às 13h</p>
              </div>

              {/* A Câmara */}
              <div>
                <h4 className="text-white font-semibold text-sm mb-4">A Câmara</h4>
                <ul className="space-y-2">
                  <li><Link href="/vereadores" className="text-white text-sm hover:text-green-300 cursor-pointer">Vereadores</Link></li>
                  <li><Link href="/mesa-diretora" className="text-white text-sm hover:text-green-300 cursor-pointer">Mesa Diretora</Link></li>
                  <li><Link href="/comissoes" className="text-white text-sm hover:text-green-300 cursor-pointer">Comissões</Link></li>
                </ul>
              </div>

              {/* Legislação */}
              <div>
                <h4 className="text-white font-semibold text-sm mb-4">Legislação</h4>
                <ul className="space-y-2">
                  <li><Link href="/atividades" className="text-white text-sm hover:text-green-300 cursor-pointer">Atividades Legislativas</Link></li>
                  <li><Link href="/documentos" className="text-white text-sm hover:text-green-300 cursor-pointer">Documentos</Link></li>
                  <li><Link href="/noticias" className="text-white text-sm hover:text-green-300 cursor-pointer">Notícias</Link></li>
                </ul>
              </div>
            </div>

            {/* Endereço */}
            <div className="mt-6">
              <div className="bg-blue-800/30 rounded-lg p-4">
                <h4 className="text-white font-semibold text-sm mb-2">Endereço</h4>
                <p className="text-white text-lg font-medium">Av. João Araújo Lins, 65, Centro</p>
              </div>
            </div>
          </div>
        </div>

        {/* Rodapé Final */}
        <div className="w-full py-4 px-6 border-t border-blue-700/30 bg-indigo-900">
          <div className="max-w-7xl mx-auto">
            <div className="flex flex-col md:flex-row justify-between items-center">
              <p className="text-white text-sm">&copy; 2025 - Câmara Municipal de Espinosa - Todos os direitos reservados</p>
              <div className="flex items-center space-x-4 mt-2 md:mt-0">
                <a href="https://facebook.com" target="_blank" rel="noopener noreferrer" 
                   className="text-white hover:text-green-300 transition-colors" aria-label="Facebook">
                  <Facebook size={16} />
                </a>
                <a href="https://youtube.com" target="_blank" rel="noopener noreferrer" 
                   className="text-white hover:text-green-300 transition-colors" aria-label="YouTube">
                  <Youtube size={16} />
                </a>
                <a href="https://instagram.com" target="_blank" rel="noopener noreferrer" 
                   className="text-white hover:text-green-300 transition-colors" aria-label="Instagram">
                  <Instagram size={16} />
                </a>
              </div>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
