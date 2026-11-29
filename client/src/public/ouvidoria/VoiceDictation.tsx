import { useEffect, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";
import { appendDictation, speechConstructor, speechErrorMessage, type SpeechRecognizer } from "./speech";

type Props = { value: string; onChange: (text: string) => void };

export default function VoiceDictation({ value, onChange }: Props) {
  const [supported, setSupported] = useState<boolean | null>(null);
  const [listening, setListening] = useState(false);
  const [started, setStarted] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [interim, setInterim] = useState("");
  const [message, setMessage] = useState("");
  const recognizer = useRef<SpeechRecognizer | null>(null);
  const latest = useRef({ value, onChange });
  latest.current = { value, onChange };

  useEffect(() => {
    setSupported(window.isSecureContext && !!speechConstructor());
    return () => {
      const active = recognizer.current;
      recognizer.current = null;
      if (active) {
        active.onstart = active.onresult = active.onerror = active.onend = null;
        active.abort();
      }
    };
  }, []);

  function start() {
    const Constructor = speechConstructor();
    if (!Constructor || recognizer.current) return;
    const active = new Constructor();
    const committed = new Set<number>();
    active.lang = "pt-BR";
    active.continuous = true;
    active.interimResults = true;
    active.onstart = () => setStarted(true);
    active.onresult = (event) => {
      let preview = "";
      for (let index = event.resultIndex; index < event.results.length; index++) {
        const result = event.results[index];
        if (result.isFinal && !committed.has(index)) {
          committed.add(index);
          const next = appendDictation(latest.current.value, result[0].transcript);
          // Update the ref too: multiple finalized phrases may arrive before React renders.
          latest.current.value = next.text;
          latest.current.onChange(next.text);
          if (next.full) {
            setMessage("Limite de 10.000 caracteres atingido. Revise o texto antes de continuar.");
            setStopping(true);
            active.stop();
            break;
          }
        } else if (!result.isFinal) {
          preview += result[0].transcript;
        }
      }
      setInterim(preview);
    };
    active.onerror = (event) => {
      if (event.error !== "aborted") setMessage(speechErrorMessage(event.error));
      setInterim("");
    };
    active.onend = () => {
      recognizer.current = null;
      setListening(false);
      setStarted(false);
      setStopping(false);
      setInterim("");
      setMessage((previous) => previous || "Microfone desligado. Revise e, se necessário, corrija o texto antes de continuar.");
    };
    recognizer.current = active;
    setMessage("");
    setInterim("");
    setListening(true);
    setStarted(false);
    try {
      active.start();
    } catch {
      active.onstart = active.onresult = active.onerror = active.onend = null;
      recognizer.current = null;
      setListening(false);
      setMessage("Não foi possível iniciar o microfone. Tente novamente ou continue digitando.");
    }
  }

  function stop() {
    setStopping(true);
    recognizer.current?.stop();
  }

  return (
    <div className="hl-dictation">
      <div className="hl-dictation-toolbar">
        <button
          type="button"
          className="hl-button hl-button-secondary"
          onClick={listening ? stop : start}
          disabled={supported !== true || stopping || (!listening && value.length >= 10000)}
          aria-pressed={listening}
          aria-controls="description"
          aria-describedby="dictation-help"
        >
          {listening ? <Square size={17} aria-hidden="true" /> : <Mic size={18} aria-hidden="true" />}
          {stopping ? "Finalizando transcrição…" : listening ? "Parar microfone" : "Usar microfone"}
        </button>
        <span className="hl-help" id="dictation-help">
          {supported === false
            ? "Transcrição não disponível neste navegador. Tente um navegador compatível, como Chrome, ou continue digitando."
            : "Fale em português. A fala será adicionada ao texto, sem apagar o que você já escreveu."}
        </span>
      </div>
      {supported === true && (
        <p className="hl-help hl-dictation-privacy">
          Ao ativar, você autoriza o uso do microfone. O navegador pode enviar o áudio ao seu serviço de reconhecimento de voz; este portal não salva o áudio. Revise a transcrição antes de enviar.
        </p>
      )}
      <p className="hl-dictation-status hl-help" role="status" aria-live="polite" aria-atomic="true">
        {message || (stopping ? "Finalizando a transcrição…" : listening ? started ? "Microfone ativo. Fale agora; use “Parar microfone” ao terminar." : "Solicitando acesso ao microfone…" : "")}
      </p>
      {interim && <p className="hl-help hl-dictation-preview">Transcrevendo: {interim}</p>}
    </div>
  );
}