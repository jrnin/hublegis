import { useEffect, useRef, useState } from "react";
import SafeSidebar from "./SafeSidebar";
import SafeNavbar from "./SafeNavbar";
import ModuleAccessBoundary from "./ModuleAccessBoundary";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";

interface SafeLayoutProps {
  children: React.ReactNode;
}

export default function SafeLayout({ children }: SafeLayoutProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 768px)");
    const closeOnDesktop = () => {
      if (desktop.matches) setSidebarOpen(false);
    };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  useEffect(() => {
    if (wasOpen.current && !sidebarOpen) menuButtonRef.current?.focus();
    wasOpen.current = sidebarOpen;
  }, [sidebarOpen]);

  return (
    <div className="flex h-[100dvh] min-h-[100dvh] overflow-hidden bg-slate-50">
      <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
        <SheetContent
          side="left"
          className="w-[min(19rem,calc(100vw-2.5rem))] max-w-none border-r border-slate-200 bg-[#fbfcfd] p-0 shadow-2xl md:hidden"
          overlayClassName="bg-slate-950/45 backdrop-blur-[2px]"
        >
          <SheetTitle className="sr-only">Menu principal</SheetTitle>
          <SheetDescription className="sr-only">Navegação dos módulos do Sistema Legislativo</SheetDescription>
          <SafeSidebar onNavigate={() => setSidebarOpen(false)} />
        </SheetContent>
      </Sheet>

      {/* Static sidebar for desktop */}
      <div className="hidden md:flex md:flex-shrink-0">
        <div className="flex flex-col w-64 h-full">
          <div className="h-full w-64 overflow-hidden border-r border-slate-200/80 bg-white">
            <SafeSidebar />
          </div>
        </div>
      </div>

      {/* Main content */}
      <div className="flex flex-col w-0 flex-1 overflow-hidden">
        <SafeNavbar setSidebarOpen={setSidebarOpen} menuButtonRef={menuButtonRef} />
        <main data-route-scroll-container className="flex-1 relative overflow-y-auto focus:outline-none px-1 pb-4 pt-6">
          <div className="max-w-7xl mx-auto">
            <ModuleAccessBoundary>{children}</ModuleAccessBoundary>
          </div>
        </main>
      </div>
    </div>
  );
}