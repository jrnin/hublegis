import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { 
  Accessibility, 
  Type, 
  Contrast,
  Moon,
  BookOpen,
  RotateCcw,
  Volume2,
  X,
} from "lucide-react";

interface AccessibilityState {
  highContrast: boolean;
  darkMode: boolean;
  fontSize: number;
  textSpacing: boolean;
  readingMode: boolean;
  soundEnabled: boolean;
}

export function AccessibilityWidget({ className = "" }: { className?: string }) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [accessibility, setAccessibility] = useState<AccessibilityState>({
    highContrast: false,
    darkMode: false,
    fontSize: 16,
    textSpacing: false,
    readingMode: false,
    soundEnabled: true,
  });

  // Load accessibility preferences from localStorage
  useEffect(() => {
    const saved = localStorage.getItem('accessibility-preferences');
    if (saved) {
      const parsedState = JSON.parse(saved);
      setAccessibility(parsedState);
      applyAccessibilitySettings(parsedState);
    }
  }, []);

  // Save accessibility preferences to localStorage
  useEffect(() => {
    localStorage.setItem('accessibility-preferences', JSON.stringify(accessibility));
    applyAccessibilitySettings(accessibility);
  }, [accessibility]);

  const applyAccessibilitySettings = (settings: AccessibilityState) => {
    const root = document.documentElement;

    // High contrast mode
    if (settings.highContrast) {
      root.classList.add('accessibility-high-contrast');
    } else {
      root.classList.remove('accessibility-high-contrast');
    }

    // Dark mode
    if (settings.darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }

    // Font size
    root.style.fontSize = `${settings.fontSize}px`;

    // Text spacing
    if (settings.textSpacing) {
      root.classList.add('accessibility-text-spacing');
    } else {
      root.classList.remove('accessibility-text-spacing');
    }

    // Reading mode
    if (settings.readingMode) {
      root.classList.add('accessibility-reading-mode');
    } else {
      root.classList.remove('accessibility-reading-mode');
    }
  };

  const toggleSetting = (setting: keyof AccessibilityState) => {
    if (setting === 'fontSize') return; // Font size handled separately

    setAccessibility(prev => ({
      ...prev,
      [setting]: !prev[setting]
    }));
  };

  const adjustFontSize = (increment: boolean) => {
    setAccessibility(prev => ({
      ...prev,
      fontSize: increment 
        ? Math.min(prev.fontSize + 2, 24) 
        : Math.max(prev.fontSize - 2, 12)
    }));
  };

  const resetSettings = () => {
    const defaultSettings: AccessibilityState = {
      highContrast: false,
      darkMode: false,
      fontSize: 16,
      textSpacing: false,
      readingMode: false,
      soundEnabled: true,
    };
    setAccessibility(defaultSettings);
  };

  const controlClass = "h-8 w-8 rounded-full border border-white/40 !text-white hover:!bg-white/15 hover:!text-white focus-visible:ring-2 focus-visible:ring-white";
  const activeControlClass = "!bg-white !text-blue-950 hover:!bg-white/90 hover:!text-blue-950";

  return (
    <div className={`relative z-[70] flex items-center gap-1 text-white ${className}`}>
      <Button
        type="button"
        variant="ghost"
        onClick={() => setIsExpanded(!isExpanded)}
        className="h-9 gap-1.5 rounded-full px-2 text-white hover:bg-white/15 hover:text-white sm:px-3"
        aria-expanded={isExpanded}
        aria-label="Opções de acessibilidade"
        title="Opções de acessibilidade"
      >
        <Accessibility size={18} aria-hidden="true" />
        <span className="text-xs font-semibold sm:text-sm">Acessibilidade</span>
      </Button>

      <div role="group" aria-label="Controles de acessibilidade" className="flex items-center gap-1">
        <Button type="button" variant="ghost" size="icon" className={controlClass} aria-label="Diminuir tamanho do texto" title={`Diminuir fonte · ${accessibility.fontSize}px`} onClick={() => adjustFontSize(false)} disabled={accessibility.fontSize <= 12}>A−</Button>
        <Button type="button" variant="ghost" size="icon" className={controlClass} aria-label="Aumentar tamanho do texto" title={`Aumentar fonte · ${accessibility.fontSize}px`} onClick={() => adjustFontSize(true)} disabled={accessibility.fontSize >= 24}>A+</Button>
        <Button type="button" variant="ghost" size="icon" className={`${controlClass} ${accessibility.highContrast ? activeControlClass : ""}`} aria-label="Alto contraste" aria-pressed={accessibility.highContrast} title="Alto contraste" onClick={() => toggleSetting('highContrast')}><Contrast size={17} aria-hidden="true" /></Button>
        <Button type="button" variant="ghost" size="icon" className={`${controlClass} ${accessibility.darkMode ? activeControlClass : ""}`} aria-label="Modo escuro" aria-pressed={accessibility.darkMode} title="Modo escuro" onClick={() => toggleSetting('darkMode')}><Moon size={17} aria-hidden="true" /></Button>
        <Button type="button" variant="ghost" size="icon" className={`${controlClass} ${accessibility.textSpacing ? activeControlClass : ""}`} aria-label="Espaçamento do texto" aria-pressed={accessibility.textSpacing} title="Espaçamento do texto" onClick={() => toggleSetting('textSpacing')}><Type size={17} aria-hidden="true" /></Button>
        <Button type="button" variant="ghost" size="icon" className={`${controlClass} ${accessibility.readingMode ? activeControlClass : ""}`} aria-label="Modo leitura" aria-pressed={accessibility.readingMode} title="Modo leitura" onClick={() => toggleSetting('readingMode')}><BookOpen size={17} aria-hidden="true" /></Button>
        <Button type="button" variant="ghost" size="icon" className={controlClass} aria-label="Redefinir acessibilidade" title="Redefinir acessibilidade" onClick={resetSettings}><RotateCcw size={17} aria-hidden="true" /></Button>
      </div>

      {isExpanded && (
        <Card role="dialog" aria-label="Opções adicionais de acessibilidade" className="absolute right-0 top-full z-[80] mt-2 w-72 max-w-[calc(100vw-2rem)] border border-slate-200 bg-white text-slate-900 shadow-xl dark:border-slate-700 dark:bg-slate-800 dark:text-white">
          <CardContent className="space-y-4 p-4">
            <div className="flex items-center justify-between gap-3">
              <h3 className="flex items-center gap-2 text-base font-semibold">
                <Accessibility size={18} aria-hidden="true" />
                Acessibilidade
              </h3>
              <Button type="button" variant="ghost" size="icon" className="h-8 w-8" aria-label="Fechar opções de acessibilidade" onClick={() => setIsExpanded(false)}>
                <X size={16} aria-hidden="true" />
              </Button>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-sm"><Volume2 size={16} aria-hidden="true" />Sons</span>
              <Button type="button" onClick={() => toggleSetting('soundEnabled')} variant={accessibility.soundEnabled ? "default" : "outline"} size="sm" className="h-8">
                {accessibility.soundEnabled ? 'Ativado' : 'Desativado'}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">As opções de contraste, fonte e leitura também estão disponíveis diretamente nesta barra.</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}