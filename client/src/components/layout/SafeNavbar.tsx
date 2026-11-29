import { Menu } from "lucide-react";
import type { RefObject } from "react";
import SessionAgendaNotificationBell from "@/components/ui/notifications/SessionAgendaNotificationBell";

interface SafeNavbarProps {
  setSidebarOpen: (open: boolean) => void;
  menuButtonRef?: RefObject<HTMLButtonElement>;
}

export default function SafeNavbar({ setSidebarOpen, menuButtonRef }: SafeNavbarProps) {
  return (
    <div className="relative z-10 flex h-16 flex-shrink-0 border-b border-slate-200 bg-white shadow-sm">
      <button
        type="button"
        ref={menuButtonRef}
        aria-label="Abrir menu de navegação"
        aria-haspopup="dialog"
        className="flex w-14 shrink-0 items-center justify-center border-r border-slate-200 text-slate-600 transition-colors hover:bg-slate-50 focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2c7568] md:hidden"
        onClick={() => setSidebarOpen(true)}
      >
        <Menu className="h-6 w-6" />
      </button>

      <div className="flex min-w-0 flex-1 items-center justify-between gap-2 px-3 sm:px-5">
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-base font-semibold leading-tight text-slate-900 sm:text-lg">
            Sistema de Gerenciamento Legislativo
          </h2>
          <p className="mt-0.5 hidden truncate text-[11px] text-slate-500 sm:block">Câmara Municipal de Urânia</p>
        </div>
        <SessionAgendaNotificationBell />
      </div>
    </div>
  );
}