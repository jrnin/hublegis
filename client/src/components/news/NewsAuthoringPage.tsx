import { useLocation, useParams } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, FileText, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NewsArticle, NewsCategory } from "@shared/schema";
import NewsForm from "@/components/news/NewsForm";

export default function NewsAuthoringPage() {
  const params = useParams<{ id?: string }>();
  const [, setLocation] = useLocation();
  const editId = params.id ? Number(params.id) : null;
  const categoriesQuery = useQuery<NewsCategory[]>({
    queryKey: ["/api/news/categories"],
    queryFn: async () => {
      const response = await fetch("/api/news/categories", { credentials: "include" });
      if (!response.ok) throw new Error("Não foi possível carregar as categorias.");
      return response.json();
    },
  });
  const articleQuery = useQuery<NewsArticle>({
    queryKey: ["/api/news", editId],
    enabled: Boolean(editId && Number.isInteger(editId) && editId > 0),
    queryFn: async () => {
      const response = await fetch(`/api/news/${editId}`, { credentials: "include" });
      if (!response.ok) throw new Error("Não foi possível carregar esta notícia.");
      return response.json();
    },
  });

  if (categoriesQuery.isLoading || (editId && articleQuery.isLoading)) {
    return <div className="grid min-h-[60vh] place-items-center bg-[#f3f5f0]"><div className="w-full max-w-2xl space-y-4 px-6" aria-label="Carregando editor"><div className="h-8 w-48 animate-pulse rounded-lg bg-[#e1e8df]" /><div className="h-24 animate-pulse rounded-2xl bg-[#e1e8df]" /><div className="h-64 animate-pulse rounded-2xl bg-[#e1e8df]" /><LoaderCircle className="mx-auto h-5 w-5 animate-spin text-[#315f4a]" /></div></div>;
  }

  const loadError = categoriesQuery.error || articleQuery.error ||
    (params.id && (!editId || !Number.isInteger(editId) || editId < 1) ? new Error("Identificador de notícia inválido.") : null);
  if (loadError) {
    return <div className="grid min-h-[60vh] place-items-center bg-[#f3f5f0] px-5"><div className="max-w-md rounded-2xl border border-[#dfe5de] bg-[#fffefa] p-8 text-center"><FileText className="mx-auto mb-3 h-8 w-8 text-[#68806f]" /><h1 className="text-xl font-semibold text-[#26382f]">Não foi possível abrir o editor</h1><p className="mt-2 text-sm text-[#718078]">{loadError.message}</p><Button className="mt-5 rounded-xl bg-[#315f4a]" onClick={() => window.location.reload()}>Tentar novamente</Button><Button variant="ghost" className="mt-2" onClick={() => setLocation("/news")}><ArrowLeft className="mr-2 h-4 w-4" />Voltar para notícias</Button></div></div>;
  }

  if (editId && !articleQuery.data) {
    return <div className="grid min-h-[60vh] place-items-center bg-[#f3f5f0]"><div className="text-center"><h1 className="text-xl font-semibold">Notícia não encontrada</h1><Button variant="outline" className="mt-4" onClick={() => setLocation("/news")}><ArrowLeft className="mr-2 h-4 w-4" />Voltar para notícias</Button></div></div>;
  }

  return <NewsForm news={articleQuery.data || null} categories={categoriesQuery.data || []} onSuccess={() => setLocation("/news")} />;
}
