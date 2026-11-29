import { useState, useEffect, useRef } from "react";
import { useLocation } from "wouter";
import { Star, Send, ThumbsUp, MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

const PAGE_NAMES: Record<string, string> = {
  "/": "Página Inicial",
  "/vereadores": "Vereadores",
  "/documentos": "Documentos Públicos",
  "/atividades": "Atividades Legislativas",
  "/comissoes": "Comissões",
  "/noticias": "Notícias",
  "/contato": "Contato",
  "/mesa-diretora": "Mesa Diretora",
  "/sessoes": "Sessões",
  "/pesquisa": "Pesquisa",
};

function getPageName(url: string): string {
  if (PAGE_NAMES[url]) return PAGE_NAMES[url];
  if (url.startsWith("/vereadores/")) return "Perfil do Vereador";
  if (url.startsWith("/documentos/")) return "Detalhe do Documento";
  if (url.startsWith("/atividades/")) return "Detalhe da Atividade";
  if (url.startsWith("/comissoes/")) return "Detalhe da Comissão";
  if (url.startsWith("/noticias/")) return "Detalhe da Notícia";
  if (url.startsWith("/eventos/")) return "Detalhe do Evento";
  return "Página Pública";
}

const STORAGE_PREFIX = "svc_rating_";
const COOLDOWN_DAYS = 7;

function normalizeUrl(raw: string) {
  return raw.split("?")[0].replace(/\/$/, "") || "/";
}

function storageKey(url: string) {
  return STORAGE_PREFIX + url.replace(/\//g, "|");
}

function hasRated(url: string): boolean {
  try {
    const val = localStorage.getItem(storageKey(url));
    if (!val) return false;
    return (Date.now() - parseInt(val, 10)) / 86_400_000 < COOLDOWN_DAYS;
  } catch {
    return false;
  }
}

function saveRated(url: string) {
  try {
    localStorage.setItem(storageKey(url), Date.now().toString());
  } catch {}
}

const LABELS = ["", "Muito ruim", "Ruim", "Regular", "Bom", "Excelente!"];

export default function ServiceRatingWidget() {
  const [location] = useLocation();

  // Normalise the current page URL
  const pageUrl = normalizeUrl(location);
  const pageName = getPageName(pageUrl);

  // Track the last URL we've rendered for, so we can reset state on navigation
  const lastUrlRef = useRef(pageUrl);

  const [hidden, setHidden] = useState(() => hasRated(pageUrl));
  const [hovered, setHovered] = useState(0);
  const [selected, setSelected] = useState(0);
  const [comment, setComment] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);

  // Reset widget state whenever the user navigates to a different page
  useEffect(() => {
    if (lastUrlRef.current === pageUrl) return;
    lastUrlRef.current = pageUrl;

    // Check if THIS new page has already been rated
    setHidden(hasRated(pageUrl));
    setSelected(0);
    setHovered(0);
    setComment("");
    setSubmitted(false);
  }, [pageUrl]);

  // Don't render at all if this page was already rated recently
  if (hidden) return null;

  const handleSubmit = async () => {
    if (!selected || loading) return;
    setLoading(true);
    try {
      await fetch("/api/service-ratings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pageUrl,
          pageName,
          rating: selected,
          comment: comment.trim() || null,
          userAgent: navigator.userAgent,
        }),
      });
    } catch {
      // fail silently — still mark as rated and thank the user
    }
    saveRated(pageUrl);
    setSubmitted(true);
    setLoading(false);
  };

  const displayRating = hovered || selected;

  // ── THANK YOU STATE ───────────────────────────────────────────────────────
  if (submitted) {
    return (
      <div className="w-full bg-gradient-to-br from-green-50 to-emerald-50 border-t border-green-200">
        <div className="max-w-7xl mx-auto px-4 py-8">
          <div className="max-w-xl mx-auto flex flex-col items-center text-center gap-4">
            <div className="w-16 h-16 rounded-full bg-green-100 flex items-center justify-center shadow-sm">
              <ThumbsUp className="w-8 h-8 text-green-600" />
            </div>
            <div>
              <h3 className="text-xl font-semibold text-green-800">
                Obrigado pela sua avaliação!
              </h3>
              <p className="text-sm text-green-700 mt-1">
                {selected === 5
                  ? "Ficamos muito felizes com o seu elogio. Continuaremos trabalhando para servir melhor os cidadãos de Urânia."
                  : "Sua sugestão é muito importante para nós. Vamos trabalhar para melhorar continuamente os nossos serviços."}
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── RATING FORM ───────────────────────────────────────────────────────────
  return (
    <div className="w-full bg-gradient-to-br from-green-50 to-slate-50 border-t border-slate-200">
      <div className="max-w-7xl mx-auto px-4 py-8">
        <div className="max-w-xl mx-auto flex flex-col items-center gap-4">

          {/* Heading */}
          <div className="flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-[#0B663C] shrink-0" />
            <span className="text-sm font-medium text-gray-600">
              Como você avalia esta página?{" "}
              <span className="text-gray-400 font-normal">({pageName})</span>
            </span>
          </div>

          {/* Stars */}
          <div className="flex items-center gap-1" role="group" aria-label="Avaliação em estrelas">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                onClick={() => setSelected(star)}
                onMouseEnter={() => setHovered(star)}
                onMouseLeave={() => setHovered(0)}
                className="transition-transform hover:scale-110 focus:outline-none"
                aria-label={`${star} estrela${star > 1 ? "s" : ""} — ${LABELS[star]}`}
              >
                <Star
                  className={`w-9 h-9 transition-colors duration-150 ${
                    star <= displayRating
                      ? "fill-yellow-400 text-yellow-400"
                      : "text-gray-300"
                  }`}
                />
              </button>
            ))}
          </div>

          {/* Rating label */}
          {displayRating > 0 && (
            <p className="text-sm font-semibold text-gray-700 -mt-1">
              {LABELS[displayRating]}
            </p>
          )}

          {/* Follow-up form after star selection */}
          {selected > 0 && (
            <div className="w-full flex flex-col gap-3 mt-1">
              {selected === 5 ? (
                <p className="text-sm text-center text-green-700 font-medium">
                  🎉 Ficamos muito felizes! Deseja deixar algum comentário?
                </p>
              ) : (
                <p className="text-sm text-center text-gray-600 font-medium">
                  O que poderíamos melhorar?
                </p>
              )}

              <Textarea
                placeholder={
                  selected === 5
                    ? "Deixe um comentário opcional..."
                    : "Sua sugestão é muito importante para nós..."
                }
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                className="text-sm resize-none h-20"
                maxLength={500}
              />

              <div className="flex justify-center">
                <Button
                  onClick={handleSubmit}
                  disabled={loading}
                  size="sm"
                  className="flex items-center gap-2 bg-[#0B663C] hover:bg-[#169E58]"
                >
                  <Send className="w-4 h-4" />
                  {loading ? "Enviando..." : "Enviar avaliação"}
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
