import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useLocation } from 'wouter';
import ServiceRatingWidget from './ServiceRatingWidget';
import { Helmet } from 'react-helmet';
import logoPath from '@assets/logo-camara-urania.png';
import { officialLinks } from '@shared/municipality';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/queryClient';
import { 
  Menu, 
  X, 
  Sun, 
  Moon, 
  ChevronDown, 
  Facebook, 
  Instagram,
  Twitter, 
  Youtube,
  MessageCircle,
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
  Link2,
  Shield,
  MessageSquareText,
  ClipboardList
} from 'lucide-react';
import PublicMegaMenu from './PublicMegaMenu';
import { menuDocumentSchema, publicMenuItems, orderedMenuChildren, type MenuNode } from '@shared/siteMenus';
import { menuIconMap } from '@/lib/siteMenuIcons';
import type { LucideIcon } from 'lucide-react';
import type { PublicMenuCategory } from './PublicMegaMenu';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import SearchButton from '@/components/search/SearchButton';
import { AccessibilityWidget } from '@/components/AccessibilityWidget';
import { LatestEventWidget } from '@/components/LatestEventWidget';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { 
  Sheet, 
  SheetContent, 
  SheetTrigger,
  SheetClose,
  SheetTitle
} from '@/components/ui/sheet';
import './public-theme.css';
import PublicBreadcrumb from './components/PublicBreadcrumb';

interface PublicLayoutProps {
  children: React.ReactNode;
}
interface PublicNavigationLink {
  name: string;
  href: string;
  external: boolean;
  newTab: boolean;
  icon: LucideIcon | null;
  active: boolean;
  submenu?: Array<{ name: string; href: string; external: boolean; newTab: boolean; icon: LucideIcon | null }>;
  megaMenu?: PublicMenuCategory[];
}

export default function PublicLayout({ children }: PublicLayoutProps) {
  const [location] = useLocation();

  const [isDarkMode, setIsDarkMode] = useState(false);
  const [isHighContrast, setIsHighContrast] = useState(false);
  const [fontSize, setFontSize] = useState(16);
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMenuHidden, setIsMenuHidden] = useState(false);
  const [lastScrollY, setLastScrollY] = useState(0);
  const [isMuted, setIsMuted] = useState(true);
  const [openDropdowns, setOpenDropdowns] = useState<Record<string, boolean>>({});
  const [selectedCategories, setSelectedCategories] = useState<Record<string, number>>({});
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isDesktopMenuOpen, setIsDesktopMenuOpen] = useState(false);
  const lastMenuTrigger = useRef<HTMLElement | null>(null);
  const isAnySubmenuOpen = Object.values(openDropdowns).some(Boolean);

  // Buscar dados meteorológicos da API
  const { data: weather } = useQuery({
    queryKey: ['/api/weather/current'],
    refetchInterval: 10 * 60 * 1000, // Atualizar a cada 10 minutos
    staleTime: 5 * 60 * 1000, // Considerar stale após 5 minutos
  });
  const menuQuery = useQuery<{ revision: number; items: MenuNode[] }>({
    queryKey: ['/api/public/site-menus'],
    queryFn: async () => menuDocumentSchema.parse(await apiRequest<{ revision: number; items: MenuNode[] }>('/api/public/site-menus')),
    staleTime: 30_000,
    refetchInterval: 60_000,
    retry: false,
  });
  const visibleMenuItems = menuQuery.data ? publicMenuItems(menuQuery.data.items) : [];
  const mainMenuLinks: PublicNavigationLink[] = orderedMenuChildren(visibleMenuItems, null).map((node) => {
    const children = orderedMenuChildren(visibleMenuItems, node.id);
    const Icon = menuIconMap[node.icon];
    const common = {
      name: node.label,
      href: node.href,
      external: node.external,
      newTab: node.newTab,
      icon: Icon,
      active: node.kind === "link" && location === node.href,
    };
    if (node.kind === 'mega') return {
      ...common,
      megaMenu: children.map((group) => ({
        category: group.label,
        icon: menuIconMap[group.icon] || undefined,
        items: orderedMenuChildren(visibleMenuItems, group.id).map((item) => ({
          name: item.label, description: item.description, href: item.href, external: item.external,
          newTab: item.newTab, icon: menuIconMap[item.icon] || undefined,
        })),
      })),
    };
    if (node.kind === 'submenu') return {
      ...common,
      submenu: children.map((item) => ({
        name: item.label, href: item.href, external: item.external, newTab: item.newTab,
        icon: menuIconMap[item.icon],
      })),
    };
    return common;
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

  const closePublicMenus = useCallback((restoreFocus = false) => {
    setOpenDropdowns({});
    if (restoreFocus) requestAnimationFrame(() => lastMenuTrigger.current?.focus());
  }, []);

  const handleToggleDropdown = (menuName: string, open: boolean) => {
    if (open) {
      setOpenDropdowns({ [menuName]: true });
    } else {
      setOpenDropdowns((previous) => {
        if (!previous[menuName]) return previous;
        const next = { ...previous };
        delete next[menuName];
        return next;
      });
    }
  };

  const rememberMenuTrigger = (event: React.SyntheticEvent<HTMLButtonElement>) => {
    lastMenuTrigger.current = event.currentTarget;
  };

  useEffect(() => {
    closePublicMenus();
    setIsMobileMenuOpen(false);
    setIsDesktopMenuOpen(false);
  }, [location, closePublicMenus]);

  useEffect(() => {
    const breakpoint = window.matchMedia('(min-width: 1024px)');
    const closeOnLayoutChange = () => {
      closePublicMenus();
      setIsMobileMenuOpen(false);
      setIsDesktopMenuOpen(false);
    };
    breakpoint.addEventListener('change', closeOnLayoutChange);
    return () => breakpoint.removeEventListener('change', closeOnLayoutChange);
  }, [closePublicMenus]);

  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && isAnySubmenuOpen) closePublicMenus(true);
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [isAnySubmenuOpen, closePublicMenus]);

  // Serviços de acesso rápido para o menu hambúrguer
  const quickServices = [
    { name: 'Documentos', href: '/documentos', icon: FileText },
    { name: 'Eventos', href: '/eventos', icon: Calendar },
    { name: 'Vereadores', href: '/vereadores', icon: Users },
    { name: 'Mesa Diretora', href: '/mesa-diretora', icon: Building },
    { name: 'Ouvidoria', href: '/ouvidoria', icon: Shield },
    { name: 'Formulários', href: '/public/formularios', icon: ClipboardList },
    { name: 'Contato', href: '/contato', icon: Phone },
  ];

  return (
    <div className={`public-portal min-h-screen flex flex-col ${isDarkMode ? 'dark bg-slate-900 text-white' : 'bg-white'} ${isHighContrast ? 'high-contrast' : ''}`}>
      <Helmet>
        <title>Câmara Municipal de Urânia - Poder Legislativo</title>
        <meta name="description" content="Portal público do Sistema Legislativo Municipal. Acesse informações sobre vereadores, documentos, atividades legislativas e mais." />
      </Helmet>

      {isAnySubmenuOpen && !isMobileMenuOpen && !isDesktopMenuOpen && (
        <button
          type="button"
          data-testid="public-submenu-overlay"
          aria-label="Fechar submenu"
          className="fixed inset-0 z-[45] cursor-default bg-slate-950/20 backdrop-blur-[1px] transition-opacity"
          onClick={() => closePublicMenus(true)}
        />
      )}

      {/* Top bar com opções de acessibilidade e redes sociais */}
      <div className="w-full py-3 px-4 text-white text-sm bg-[#0B663C]">
        <div className="max-w-7xl mx-auto flex flex-wrap justify-between items-center gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <AccessibilityWidget />
          </div>


          <div className="flex items-center space-x-4 mt-2 sm:mt-0">
            <Link
              href="/mapa-do-site"
              className="whitespace-nowrap hover:text-green-300 transition-colors"
            >
              Mapa do Site
            </Link>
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
              <a href={officialLinks.instagram} target="_blank" rel="noopener noreferrer" aria-label="Instagram">
                <Instagram size={16} />
              </a>
              <a href={officialLinks.facebook} target="_blank" rel="noopener noreferrer" aria-label="Facebook">
                <Facebook size={16} />
              </a>              
              <a href={officialLinks.youtube} target="_blank" rel="noopener noreferrer" aria-label="Youtube">
                <Youtube size={16} />
              </a>
              <a href={officialLinks.whatsapp} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp">
                <MessageCircle size={16} />
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Header principal com vídeo de background */}
      <div className="relative">


        {/* Header/Navbar com efeito glass */}
        <header 
            className={`w-full py-4 z-[46] ${
            isScrolled 
              ? 'fixed top-0 left-0 right-0 backdrop-blur-md bg-white/80 dark:bg-slate-900/80 shadow-lg transition-all duration-300 ease-in-out' 
              : location === '/public' 
                ? 'absolute top-0 left-0 right-0 backdrop-blur-md bg-transparent'
                : `relative ${isDarkMode ? 'bg-slate-800' : 'bg-white shadow'}`
          }`}
        >
          <div className="max-w-7xl mx-auto px-4">
            <div className="flex items-center justify-between gap-3">

              <div className="flex min-w-0 items-center gap-2">
                {/* Logo */}
                <Link href="/">
                  <button className="flex shrink-0 items-center space-x-3">
                      <img
                        src={logoPath}
                      alt="Câmara Municipal de Urânia — Poder Legislativo"
                      className="-translate-x-10 h-auto max-h-[4.5rem] w-44 object-contain sm:w-56"
                    />
                  </button>
                </Link>
                <LatestEventWidget className="hidden w-[155px] xl:flex 2xl:w-[175px]" />
              </div>

              {/* Lado direito: menu flutuante e hambúrguer */}
              <div className="flex items-center space-x-4">
                {/* Menu flutuante - visível em desktop */}
                <div className={`hidden lg:flex transition-transform duration-300 ease-in-out ${
                  isMenuHidden ? 'opacity-70 scale-95' : 'opacity-100 scale-100'
                }`}>
                  <nav className="flex items-center justify-center">
                    <div className="bg-white/95 backdrop-blur-lg rounded-full px-4 py-2 shadow-lg border border-gray-200/30 dark:bg-slate-800/95 dark:border-slate-700/30">
                      <div className="flex items-center gap-2">
                        {menuQuery.isError ? (
                          <button type="button" className="px-3 py-1.5 text-xs text-amber-800" onClick={() => menuQuery.refetch()}>Menus indisponíveis · tentar novamente</button>
                        ) : menuQuery.isLoading ? (
                          <span className="px-3 py-1.5 text-xs text-slate-500">Carregando menus…</span>
                        ) : mainMenuLinks.map((link) => (
                          link.megaMenu ? (
                            // MegaMenu especial para Transparência e Atividades Legislativas
                            <Popover key={link.name} open={!isMobileMenuOpen && !isDesktopMenuOpen && Boolean(openDropdowns[link.name])} onOpenChange={(open) => handleToggleDropdown(link.name, open)}>
                              <PopoverTrigger asChild>
                                <button className={`whitespace-nowrap px-1.5 py-1.5 rounded-full text-base font-medium transition-all duration-300 cursor-pointer flex items-center ${
                                  link.active
                                    ? 'bg-[#0B663C] text-white shadow-lg'
                                    : 'text-gray-700 hover:bg-green-50 hover:text-[#0B663C] dark:text-gray-300 dark:hover:bg-slate-700'
                                }`} aria-expanded={Boolean(openDropdowns[link.name])} onPointerDown={rememberMenuTrigger} onFocus={rememberMenuTrigger}>
                                  {link.icon && <link.icon size={14} className="mr-1.5" aria-hidden="true" />}
                                  {link.name}
                                  <ChevronDown size={12} className={`ml-1 transition-transform ${openDropdowns[link.name] ? 'rotate-180' : ''}`} />
                                </button>
                              </PopoverTrigger>
                              <PopoverContent
                                align="center"
                                sideOffset={12}
                                className="w-auto max-w-none border-0 bg-transparent p-0 shadow-none"
                              >
                                <PublicMegaMenu
                                  title={link.name}
                                  categories={link.megaMenu || []}
                                  selectedCategory={selectedCategories[link.name] ?? 0}
                                  onSelectCategory={(index) => setSelectedCategories((current) => ({ ...current, [link.name]: index }))}
                                  onNavigate={() => closePublicMenus()}
                                  dark={isDarkMode}
                                />
                              </PopoverContent>
                            </Popover>
                          ) : link.submenu ? (
                            // Menu dropdown normal para outros itens
                            <DropdownMenu key={link.name} modal={false} open={!isMobileMenuOpen && !isDesktopMenuOpen && Boolean(openDropdowns[link.name])} onOpenChange={(open) => handleToggleDropdown(link.name, open)}>
                              <DropdownMenuTrigger asChild>
                                <button className={`whitespace-nowrap px-1.5 py-1.5 rounded-full text-base font-medium transition-all duration-300 cursor-pointer flex items-center ${
                                  link.active
                                    ? 'bg-[#0B663C] text-white shadow-lg'
                                    : 'text-gray-700 hover:bg-green-50 hover:text-[#0B663C] dark:text-gray-300 dark:hover:bg-slate-700'
                                }`} aria-expanded={Boolean(openDropdowns[link.name])} aria-haspopup="menu" onPointerDown={rememberMenuTrigger} onFocus={rememberMenuTrigger}>
                                  {link.icon && <link.icon size={14} className="mr-1.5" aria-hidden="true" />}
                                  {link.name}
                                  <ChevronDown size={12} className={`ml-1 transition-transform ${openDropdowns[link.name] ? 'rotate-180' : ''}`} />
                                </button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent 
                                className={`${isDarkMode ? "bg-slate-800 text-white border-slate-700" : "bg-white"} shadow-2xl border-0 rounded-xl p-2`}
                              >
                                {link.submenu?.map((subItem) => (
                                  (subItem.external || subItem.newTab) ? (
                                    <DropdownMenuItem key={subItem.name} asChild>
                                      <a 
                                        href={subItem.href}
                                        target={subItem.newTab ? "_blank" : undefined}
                                        rel={subItem.newTab ? "noopener noreferrer" : undefined}
                                        className={`block px-4 py-2 rounded-lg text-sm transition-colors cursor-pointer ${
                                          isDarkMode 
                                            ? 'hover:bg-slate-700 text-gray-300' 
                                            : 'hover:bg-green-50 text-gray-700'
                                        }`}
                                      >
                                        {subItem.icon && <subItem.icon size={15} className="mr-2 inline-block" aria-hidden="true" />}
                                        {subItem.name}
                                      </a>
                                    </DropdownMenuItem>
                                  ) : (
                                    <DropdownMenuItem key={subItem.name} asChild>
                                      <Link href={subItem.href} className={`block px-4 py-2 rounded-lg text-sm transition-colors cursor-pointer w-full text-left ${
                                        isDarkMode
                                          ? 'hover:bg-slate-700 text-gray-300'
                                          : 'hover:bg-green-50 text-gray-700'
                                      }`}>
                                        {subItem.icon && <subItem.icon size={15} className="mr-2 inline-block" aria-hidden="true" />}
                                        {subItem.name}
                                      </Link>
                                    </DropdownMenuItem>
                                  )
                                ))}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          ) : (link.external || link.newTab) ? (
                            <a key={link.name} href={link.href} target={link.newTab ? "_blank" : undefined} rel={link.newTab ? "noopener noreferrer" : undefined} className={`whitespace-nowrap px-1.5 py-1.5 rounded-full text-base font-medium transition-all duration-300 ${
                              link.active ? 'bg-[#0B663C] text-white shadow-lg' : 'text-gray-700 hover:bg-green-50 hover:text-[#0B663C] dark:text-gray-300 dark:hover:bg-slate-700'
                            }`}>
                              {link.icon && <link.icon size={14} className="mr-1.5 inline-block" aria-hidden="true" />}{link.name}
                            </a>
                          ) : (
                            <Link key={link.href} href={link.href}>
                              <button className={`whitespace-nowrap px-1.5 py-1.5 rounded-full text-base font-medium transition-all duration-300 cursor-pointer ${
                                link.active
                                  ? 'bg-[#0B663C] text-white shadow-lg'
                                  : 'text-gray-700 hover:bg-green-50 hover:text-[#0B663C] dark:text-gray-300 dark:hover:bg-slate-700'
                              }`}>
                                {link.icon && <link.icon size={14} className="mr-1.5 inline-block" aria-hidden="true" />}{link.name}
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
                  <Sheet open={isDesktopMenuOpen} onOpenChange={(open) => {
                    closePublicMenus();
                    setIsDesktopMenuOpen(open);
                  }}>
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
                    <SheetContent side="right" aria-describedby={undefined} overlayClassName="bg-slate-950/20 backdrop-blur-[1px]" overlayProps={{ "data-testid": "public-submenu-overlay" }} className={`w-80 ${isDarkMode ? "bg-slate-800 text-white" : "bg-white"}`}>
                      <div className="flex flex-col h-full">
                        <div className="flex justify-between items-center pb-4 border-b">
                          <SheetTitle className="text-xl font-bold">Menu Rápido</SheetTitle>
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
                              href={officialLinks.transparency}
                              target="_blank" 
                              rel="noopener noreferrer"
                              onClick={() => setIsDesktopMenuOpen(false)}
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
                              onClick={() => setIsDesktopMenuOpen(false)}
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
                  <Sheet open={isMobileMenuOpen} onOpenChange={(open) => {
                    setIsMobileMenuOpen(open);
                    closePublicMenus();
                  }}>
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
                  <SheetContent
                    side="right"
                    aria-describedby={undefined}
                    overlayClassName="bg-slate-950/20 backdrop-blur-[1px]"
                    overlayProps={{ "data-testid": "public-submenu-overlay" }}
                    onEscapeKeyDown={(event) => {
                      if (isAnySubmenuOpen) {
                        event.preventDefault();
                        closePublicMenus(true);
                      }
                    }}
                    className={isDarkMode ? "bg-slate-800 text-white" : ""}
                  >
                    <div className="flex flex-col h-full overflow-y-auto">
                      <div className="flex justify-between items-center pb-4 border-b">
                        <SheetTitle className="text-xl font-bold">Menu</SheetTitle>
                        <SheetClose asChild>
                          <Button variant="ghost" size="icon" aria-label="Fechar menu">
                            <X />
                          </Button>
                        </SheetClose>
                      </div>


                      {/* Barra de pesquisa para mobile */}
                      <div className="py-4">
                        <SearchButton />
                      </div>

                      <nav className="flex flex-col space-y-1 py-4">
                        {menuQuery.isError ? (
                          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                            <p>Não foi possível carregar os menus públicos.</p>
                            <button type="button" className="mt-2 font-semibold underline" onClick={() => menuQuery.refetch()}>Tentar novamente</button>
                          </div>
                        ) : menuQuery.isLoading ? (
                          <div className="h-10 animate-pulse rounded-lg bg-slate-100" />
                        ) : mainMenuLinks.map((link) => {
                          const isExpanded = Boolean(openDropdowns[link.name]);
                          const mobileLinkClass = `rounded-[10px] px-3 py-2 text-left text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#169E58] ${
                            isDarkMode ? "text-gray-300 hover:bg-slate-700 hover:text-white" : "text-gray-700 hover:bg-gray-100"
                          }`;
                          if (link.megaMenu) {
                            return (
                              <div key={link.name} className="space-y-2">
                                <button
                                  type="button"
                                  aria-expanded={isExpanded}
                                  aria-label={`${isExpanded ? "Fechar" : "Abrir"} submenu ${link.name}`}
                                  onFocus={rememberMenuTrigger}
                                  onClick={() => handleToggleDropdown(link.name, !isExpanded)}
                                  className={`flex w-full items-center justify-between ${mobileLinkClass}`}
                                >
                                  <span className="flex items-center gap-2">{link.icon && <link.icon size={16} aria-hidden="true" />}{link.name}</span>
                                  <ChevronDown size={16} className={`transition-transform ${isExpanded ? "rotate-180" : ""}`} />
                                </button>
                                {isExpanded && (
                                  <PublicMegaMenu
                                    title={link.name}
                                    categories={link.megaMenu}
                                    selectedCategory={selectedCategories[link.name] ?? 0}
                                    onSelectCategory={(index) => setSelectedCategories((current) => ({ ...current, [link.name]: index }))}
                                    onNavigate={() => { closePublicMenus(); setIsMobileMenuOpen(false); }}
                                    compact
                                    dark={isDarkMode}
                                  />
                                )}
                              </div>
                            );
                          }
                          if (link.submenu) {
                            return (
                              <div key={link.name} className="space-y-1">
                                <div className="flex items-center gap-1">
                                  {(link.external || link.newTab) ? (
                                    <a href={link.href} target={link.newTab ? "_blank" : undefined} rel={link.newTab ? "noopener noreferrer" : undefined} className={`min-w-0 flex-1 ${mobileLinkClass}`} onClick={() => { closePublicMenus(); setIsMobileMenuOpen(false); }}>
                                      <span className="flex items-center gap-2">{link.icon && <link.icon size={16} />}{link.name}</span>
                                    </a>
                                  ) : <Link href={link.href} className={`min-w-0 flex-1 ${mobileLinkClass}`}>
                                    <SheetClose asChild><span className="flex items-center gap-2">{link.icon && <link.icon size={16} />}{link.name}</span></SheetClose>
                                  </Link>}
                                  <button
                                    type="button"
                                    aria-expanded={isExpanded}
                                    aria-label={`${isExpanded ? "Fechar" : "Abrir"} submenu ${link.name}`}
                                    onFocus={rememberMenuTrigger}
                                    onClick={() => handleToggleDropdown(link.name, !isExpanded)}
                                    className={`rounded-[10px] p-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#169E58] ${isDarkMode ? "text-gray-300 hover:bg-slate-700" : "text-gray-700 hover:bg-gray-100"}`}
                                  >
                                    <ChevronDown size={16} className={`transition-transform ${isExpanded ? "rotate-180" : ""}`} />
                                  </button>
                                </div>
                                {isExpanded && (
                                  <div className="space-y-1 pl-4">
                                    {link.submenu.map((subItem) => (subItem.external || subItem.newTab) ? (
                                      <a key={subItem.name} href={subItem.href} target={subItem.newTab ? "_blank" : undefined} rel={subItem.newTab ? "noopener noreferrer" : undefined} onClick={() => { closePublicMenus(); setIsMobileMenuOpen(false); }} className={`block ${mobileLinkClass}`}>
                                        <span className="flex items-center gap-2">{subItem.icon && <subItem.icon size={15} />}{subItem.name}</span>
                                      </a>
                                    ) : (
                                      <Link key={subItem.name} href={subItem.href} className={`block ${mobileLinkClass}`}>
                                        <SheetClose asChild><span className="flex items-center gap-2">{subItem.icon && <subItem.icon size={15} />}{subItem.name}</span></SheetClose>
                                      </Link>
                                    ))}
                                  </div>
                                )}
                              </div>
                            );
                          }
                          if (link.external || link.newTab) return <a key={link.name} href={link.href} target={link.newTab ? "_blank" : undefined} rel={link.newTab ? "noopener noreferrer" : undefined} className={`flex items-center gap-2 ${mobileLinkClass}`} onClick={() => { closePublicMenus(); setIsMobileMenuOpen(false); }}>{link.icon && <link.icon size={16} />}{link.name}</a>;
                          return (
                            <Link key={link.href} href={link.href} className={mobileLinkClass}>
                              <SheetClose asChild><span className="flex items-center gap-2">{link.icon && <link.icon size={16} />}{link.name}</span></SheetClose>
                            </Link>
                          );
                        })}
                        <Link
                          href="/public/formularios"
                          className={`rounded-[10px] px-3 py-2 text-left text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#169E58] ${
                            isDarkMode ? "text-gray-300 hover:bg-slate-700 hover:text-white" : "text-gray-700 hover:bg-gray-100"
                          }`}
                        >
                          <SheetClose asChild>
                            <span className="flex items-center gap-2">
                              <ClipboardList className="h-4 w-4" aria-hidden="true" />
                              Formulários
                            </span>
                          </SheetClose>
                        </Link>
                      </nav>


                    </div>
                  </SheetContent>
                  </Sheet>
                </div>
              </div>
            </div>
            <div className="pb-3 xl:hidden">
              <LatestEventWidget className="w-full" />
            </div>
          </div>
        </header>


      </div>

      {/* Conteúdo principal */}
      <main className="flex-1">
        <PublicBreadcrumb pathname={location} />
        {children}
      </main>

      {/* Widget de Avaliação de Serviço */}
      <ServiceRatingWidget />

      {/* Footer */}
      <footer className="w-full" style={{backgroundColor: '#0B663C'}}>
        {/* Header do Footer com ícone, redes sociais e botões */}
        <div className="w-full py-4 px-6 border-b border-white/20 bg-[#0B663C]">
          <div className="max-w-7xl mx-auto flex flex-wrap justify-between items-center bg-[#0B663C]">
            {/* Logo/Ícone da Câmara */}
            <div className="flex items-center space-x-3">              
              <div className="hidden sm:block">
                <h3 className="text-white font-bold text-lg">Poder Legislativo</h3>
              </div>
            </div>

            {/* Redes Sociais */}
            <div className="flex flex-wrap items-center gap-3 max-w-full">
              <a href={officialLinks.instagram} target="_blank" rel="noopener noreferrer"
                 className="text-white hover:text-green-300 transition-colors" aria-label="Instagram">
                <Instagram size={20} />
              </a>
              <a href={officialLinks.facebook} target="_blank" rel="noopener noreferrer"
                 className="text-white hover:text-green-300 transition-colors" aria-label="Facebook">
                <Facebook size={20} />
              </a>
              <a href={officialLinks.youtube} target="_blank" rel="noopener noreferrer"
                 className="text-white hover:text-green-300 transition-colors" aria-label="YouTube">
                <Youtube size={20} />
              </a>
              <a href={officialLinks.whatsapp} target="_blank" rel="noopener noreferrer"
                 className="text-white hover:text-green-300 transition-colors" aria-label="WhatsApp">
                <MessageCircle size={20} />
              </a>
              <span className="text-white font-medium mx-4">Portal da Transparência</span>

              {/* Botões de Acesso */}
              <div className="flex flex-wrap gap-2">
                <Button 
                  size="sm" 
                  className="bg-[#0B663C] hover:bg-[#084d2e] border border-white/30 text-white px-4 py-2 text-sm"
                  onClick={() => window.open('https://mail.hostinger.com', '_blank')}
                >
                  Acessar Webmail
                </Button>
                <Button 
                  size="sm" 
                  className="bg-[#0B663C] hover:bg-[#084d2e] border border-white/30 text-white px-4 py-2 text-sm"
                  onClick={() => window.open('/ouvidoria', '_self')}
                >
                  Ouvidoria
                </Button>
              </div>
            </div>
          </div>
        </div>

        {/* Conteúdo Principal do Footer */}
        <div className="w-full py-8 px-6 bg-[#0B663C]">
          <div className="max-w-7xl mx-auto">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">

              {/* Telefone */}
              <div className="bg-black/10 rounded-lg p-4">
                <h4 className="text-white font-semibold text-sm mb-2">Telefone</h4>
                <p className="text-white text-xl font-bold">17 3634-1177
</p>
              </div>

              {/* Horário de Atendimento */}
              <div className="bg-black/10 rounded-lg p-4">
                <h4 className="text-white font-semibold text-sm mb-2">Horário de atendimento</h4>
                <p className="text-white text-xl font-bold">Segunda à Sexta, das 08:30 até as 16h</p>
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
              <div className="bg-black/10 rounded-lg p-4">
                <h4 className="text-white font-semibold text-sm mb-2">Endereço</h4>
                <p className="text-white text-lg font-medium">Avenida Presidente Kennedy, 1474, Urânia</p>
              </div>
            </div>
          </div>
        </div>

        {/* Rodapé Final */}
        <div className="w-full py-4 px-6 border-t border-white/20 bg-[#0B663C]">
          <div className="max-w-7xl mx-auto">
            <div className="flex flex-col md:flex-row justify-between items-center">
              <p className="text-white text-sm">&copy; 2025 - Câmara Municipal de Urânia - Todos os direitos reservados</p>
              <div className="flex items-center space-x-4 mt-2 md:mt-0">
                <Link
                  href="/mapa-do-site"
                  className="text-white text-sm hover:text-green-300 transition-colors"
                >
                  Mapa do Site
                </Link>
                <a href={officialLinks.instagram} target="_blank" rel="noopener noreferrer"
                   className="text-white hover:text-green-300 transition-colors" aria-label="Instagram">
                  <Instagram size={16} />
                </a>
                <a href={officialLinks.facebook} target="_blank" rel="noopener noreferrer"
                   className="text-white hover:text-green-300 transition-colors" aria-label="Facebook">
                  <Facebook size={16} />
                </a>
                <a href={officialLinks.youtube} target="_blank" rel="noopener noreferrer"
                   className="text-white hover:text-green-300 transition-colors" aria-label="YouTube">
                  <Youtube size={16} />
                </a>
                <a href={officialLinks.whatsapp} target="_blank" rel="noopener noreferrer"
                   className="text-white hover:text-green-300 transition-colors" aria-label="WhatsApp">
                  <MessageCircle size={16} />
                </a>
              </div>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
