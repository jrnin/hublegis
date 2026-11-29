import React, { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { X } from "lucide-react";

interface SitePopup {
  id: string;
  title: string | null;
  redirectUrl: string | null;
  displaySize: "small" | "medium" | "large";
  imageUrl: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

function safeHttpUrl(value: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    if ((url.protocol !== "http:" && url.protocol !== "https:") || url.username || url.password) return null;
    return url.href;
  } catch {
    return null;
  }
}

export default function HomeSitePopup() {
  const { data: popup } = useQuery<SitePopup | null>({
    queryKey: ["/api/public/site-popup"],
    queryFn: async () => {
      const response = await fetch("/api/public/site-popup");
      if (!response.ok) throw new Error("Pop-up indisponível");
      return response.json();
    },
    retry: false,
  });
  const [dismissed, setDismissed] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const [loadedUrl, setLoadedUrl] = useState("");
  const imageReady = Boolean(loadedUrl) && loadedUrl === popup?.imageUrl;
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const redirectUrl = safeHttpUrl(popup?.redirectUrl ?? null);
  const sizeClass = popup?.displaySize === "small"
    ? "max-w-[min(88vw,360px)]"
    : popup?.displaySize === "large"
      ? "max-w-[min(96vw,960px)]"
      : "max-w-[min(92vw,600px)]";

  useEffect(() => {
    setImageFailed(false);
    if (!popup?.imageUrl) return;
    const preload = new window.Image();
    preload.onload = () => setLoadedUrl(popup.imageUrl);
    preload.onerror = () => setImageFailed(true);
    preload.src = popup.imageUrl;
    return () => { preload.onload = null; preload.onerror = null; };
  }, [popup?.imageUrl]);

  useEffect(() => {
    if (!popup?.isActive || dismissed || imageFailed || !imageReady) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const frame = window.requestAnimationFrame(() => closeRef.current?.focus());

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setDismissed(true);
        return;
      }
      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusables = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
      ));
      if (!focusables.length) {
        event.preventDefault();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && (document.activeElement === first || !dialogRef.current.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !dialogRef.current.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus?.();
    };
  }, [popup, dismissed, imageFailed, imageReady]);

  if (!popup || dismissed || imageFailed || !popup.isActive || !imageReady) return null;
  const close = () => {
    setDismissed(true);
  };
  const image = (
    <img
      src={popup.imageUrl}
      alt={popup.title || "Comunicado da Câmara Municipal"}
      onError={() => setImageFailed(true)}
      className="block max-h-[min(82dvh,900px)] w-auto max-w-full object-contain"
    />
  );

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/45 p-3 backdrop-blur-[2px] sm:p-8"
      onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={popup.title || "Comunicado da Câmara Municipal"}
        className={`relative flex max-h-[92dvh] ${sizeClass} items-center justify-center rounded-lg bg-white p-1 shadow-2xl shadow-black/30 sm:p-2`}
      >
        <button
          ref={closeRef}
          type="button"
          aria-label="Fechar pop-up"
          onClick={close}
          className="absolute -right-2 -top-2 z-10 grid h-10 w-10 place-items-center rounded-full border border-slate-200 bg-white text-slate-800 shadow-lg transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 sm:-right-4 sm:-top-4"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
        {redirectUrl ? (
          <a href={redirectUrl} target="_blank" rel="noopener noreferrer" aria-label={`${popup.title || "Comunicado"} — abrir link em nova aba`} className="block max-h-[92dvh] max-w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-700">
            {image}
          </a>
        ) : image}
      </div>
    </div>
  );
}