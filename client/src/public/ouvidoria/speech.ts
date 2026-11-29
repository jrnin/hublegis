export type SpeechResultEvent = {
  resultIndex: number;
  results: ArrayLike<{ isFinal: boolean; [index: number]: { transcript: string } }>;
};

export type SpeechRecognizer = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onresult: ((event: SpeechResultEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

export function speechConstructor(): (new () => SpeechRecognizer) | undefined {
  const browser = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognizer;
    webkitSpeechRecognition?: new () => SpeechRecognizer;
  };
  return browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
}

export function appendDictation(current: string, transcript: string, limit = 10000) {
  const spoken = transcript.trim();
  if (!spoken) return { text: current, full: current.length >= limit };
  const separator = current && !/\s$/.test(current) ? " " : "";
  const combined = `${current}${separator}${spoken}`;
  return { text: combined.slice(0, limit), full: combined.length >= limit };
}

export function speechErrorMessage(error: string): string {
  switch (error) {
    case "not-allowed":
    case "service-not-allowed":
      return "O acesso ao microfone foi negado. Permita o microfone nas configurações do navegador. Se estiver em uma prévia incorporada, abra o portal em uma nova aba.";
    case "audio-capture":
      return "Não foi possível acessar o microfone. Verifique se ele está conectado e disponível.";
    case "no-speech":
      return "Nenhuma fala foi detectada. Tente novamente e fale próximo ao microfone.";
    case "network":
      return "A transcrição perdeu a conexão. Verifique sua internet e tente novamente.";
    case "language-not-supported":
      return "Este navegador não oferece transcrição em português. Você pode continuar digitando.";
    default:
      return "Não foi possível transcrever a fala. Tente novamente ou continue digitando.";
  }
}