import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CalendarDays, Check, ChevronDown, FileText, Image as ImageIcon, Link2, LoaderCircle, Plus, Save, Search, Trash2, Users, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { NewsArticle, NewsCategory } from "@shared/schema";
import { FlowbiteEditor } from "@/components/ui/flowbite-editor";

const schema = z.object({
  title: z.string().min(1, "Informe o título.").max(255, "O título deve ter até 255 caracteres."),
  slug: z.string().min(1, "Informe a URL amigável.").max(255),
  excerpt: z.string().max(500, "O resumo deve ter até 500 caracteres."),
  content: z.string().min(1, "Escreva o conteúdo da notícia."),
  categoryId: z.number().nullable().optional(),
  status: z.enum(["draft", "published", "archived"]),
  featured: z.boolean(),
  tags: z.array(z.string()),
  metaTitle: z.string().optional(),
  metaDescription: z.string().optional(),
  publishedAt: z.string().optional(),
});
type FormValues = z.infer<typeof schema>;
type CouncilorOption = { id: string; name: string; slug: string | null; profileImageUrl: string | null; partido: string | null };
type EventOption = { id: number; eventNumber: number; eventDate: string; eventTime: string; location: string; category: string; description: string };
type LinkOptions = { councilors: CouncilorOption[]; events: EventOption[] };

interface NewsFormProps {
  news?: NewsArticle | null;
  categories: NewsCategory[];
  onSuccess: () => void;
}

const slugify = (value: string) => value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9\s-]/g, "").trim().replace(/\s+/g, "-").replace(/-+/g, "-");
const toBoolean = (value: unknown) => value === true || value === "true" || value === 1;
const fieldClass = "mt-1.5 h-11 rounded-xl border-[#d7ded8] bg-white focus-visible:ring-[#315f4a]/20";
const localDateTime = (value: Date | string | null) => {
  if (!value) return "";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
};

export default function NewsForm({ news, categories, onSuccess }: NewsFormProps) {
  const [currentTag, setCurrentTag] = useState("");
  const [content, setContent] = useState(news?.content || "");
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState(news?.imageUrl || "");
  const [councilorIds, setCouncilorIds] = useState<string[]>([]);
  const [councilorSearch, setCouncilorSearch] = useState("");
  const [eventId, setEventId] = useState<number | null>(null);
  const [eventSearch, setEventSearch] = useState("");
  const [mediaBusy, setMediaBusy] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  useEffect(() => () => {
    if (coverPreview.startsWith("blob:")) URL.revokeObjectURL(coverPreview);
  }, [coverPreview]);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: "", slug: "", excerpt: "", content: "", categoryId: null, status: "draft",
      featured: false, tags: [], metaTitle: "", metaDescription: "", publishedAt: "",
    },
  });

  const optionsQuery = useQuery<LinkOptions>({
    queryKey: ["/api/news-link-options"],
    queryFn: async () => {
      const response = await fetch("/api/news-link-options", { credentials: "include" });
      if (!response.ok) throw new Error("Não foi possível carregar vereadores e eventos.");
      return response.json();
    },
  });

  useEffect(() => {
    if (!news) return;
    form.reset({
      title: news.title || "",
      slug: news.slug || "",
      excerpt: news.excerpt || "",
      content: news.content || "",
      categoryId: news.categoryId ?? null,
      status: (news.status as FormValues["status"]) || "draft",
      featured: toBoolean(news.featured),
      tags: news.tags || [],
      metaTitle: news.metaTitle || "",
      metaDescription: news.metaDescription || "",
      publishedAt: localDateTime(news.publishedAt),
    });
    setContent(news.content || "");
    setCoverPreview(news.imageUrl || "");
    const linked = news as NewsArticle & { councilorIds?: string[]; eventId?: number | null };
    setCouncilorIds(linked.councilorIds || []);
    setEventId(linked.eventId ?? null);
  }, [news, form]);

  const filteredCouncilors = useMemo(() => (optionsQuery.data?.councilors || []).filter((person) =>
    `${person.name} ${person.partido || ""}`.toLowerCase().includes(councilorSearch.toLowerCase())
  ), [optionsQuery.data, councilorSearch]);
  const filteredEvents = useMemo(() => (optionsQuery.data?.events || []).filter((item) =>
    `${item.category} ${item.description} ${item.location} ${item.eventNumber}`.toLowerCase().includes(eventSearch.toLowerCase())
  ), [optionsQuery.data, eventSearch]);

  const saveMutation = useMutation({
    mutationFn: async (values: FormValues) => {
      let imageUrl = coverPreview ? news?.imageUrl || null : null;
      if (coverFile) {
        const media = new FormData();
        media.append("kind", "gallery");
        media.append("files", coverFile);
        const uploadResponse = await fetch("/api/news/media", { method: "POST", credentials: "include", body: media });
        const uploadResult = await uploadResponse.json().catch(() => null);
        if (!uploadResponse.ok) throw new Error(uploadResult?.message || "Não foi possível enviar a imagem de capa.");
        imageUrl = uploadResult?.files?.[0]?.url;
        if (typeof imageUrl !== "string" || !imageUrl)
          throw new Error("O armazenamento não confirmou o envio da imagem de capa.");
      }
      const payload = {
        ...values,
        categoryId: values.categoryId ?? null,
        content,
        publishedAt: values.publishedAt ? new Date(values.publishedAt).toISOString() : null,
        imageUrl,
        councilorIds,
        eventId,
      };
      const response = await fetch(news ? `/api/news/${news.id}` : "/api/news", {
        method: news ? "PUT" : "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.message || "Não foi possível salvar a notícia.");
      }
      return response.json();
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["/api/news"] }),
        queryClient.invalidateQueries({ predicate: query => typeof query.queryKey[0] === "string" &&
          (query.queryKey[0].startsWith("/api/public/news") ||
           /^\/api\/public\/councilors\/.*\/news$/.test(query.queryKey[0])) }),
      ]);
      toast({ title: "Notícia salva", description: news ? "As alterações foram registradas." : "A notícia foi criada com sucesso." });
      onSuccess();
    },
    onError: (error: Error) => toast({ title: "Falha ao salvar", description: error.message || "Tente novamente.", variant: "destructive" }),
  });

  const onSubmit = (values: FormValues) => { if (!mediaBusy && !saveMutation.isPending) saveMutation.mutate(values); };
  const toggleCouncilor = (id: string) => setCouncilorIds((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id]);
  const selectedCouncilors = (optionsQuery.data?.councilors || []).filter((person) => councilorIds.includes(person.id));
  const selectedEvent = optionsQuery.data?.events.find((item) => item.id === eventId);

  return (
    <form onSubmit={form.handleSubmit(onSubmit, errors => toast({
      title: "Confira os campos da notícia",
      description: Object.values(errors).map(error => error?.message).filter(Boolean).join(" "),
      variant: "destructive",
    }))} className="min-h-[calc(100dvh-4rem)] bg-[#f3f5f0] text-[#26382f]">
      <div className="sticky top-0 z-20 border-b border-[#dce3dc] bg-[#f8faf6]/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-3 sm:px-7">
          <div className="flex min-w-0 items-center gap-3">
            <Button type="button" variant="ghost" size="icon" aria-label="Voltar para notícias" onClick={onSuccess} className="shrink-0 rounded-xl">
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[.17em] text-[#728579]">Câmara Municipal de Urânia</p>
              <h1 className="truncate text-lg font-semibold sm:text-xl">{news ? "Editar notícia" : "Nova notícia"}</h1>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden text-sm text-[#718078] sm:inline">{mediaBusy ? "Enviando anexos…" : saveMutation.isPending ? "Salvando alterações…" : "Salve para registrar suas alterações"}</span>
            <Button type="button" variant="outline" onClick={onSuccess} className="hidden rounded-xl sm:inline-flex">Cancelar</Button>
            <Button type="submit" disabled={saveMutation.isPending || mediaBusy || optionsQuery.isPending || optionsQuery.isError} className="rounded-xl bg-[#315f4a] text-white hover:bg-[#254d3b]">
              {saveMutation.isPending ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
              {saveMutation.isPending ? "Salvando" : news ? "Salvar alterações" : "Criar notícia"}
            </Button>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-7 sm:py-9">
        {Object.keys(form.formState.errors).length > 0 && <div role="alert" className="mb-5 rounded-xl border border-[#dca7a1] bg-[#fff4f1] px-4 py-3 text-sm text-[#873d35]">
          Confira os campos: {Object.values(form.formState.errors).map(error => error?.message).filter(Boolean).join(" ")}
        </div>}
        {saveMutation.isError && <div role="alert" className="mb-5 rounded-xl border border-[#dca7a1] bg-[#fff4f1] px-4 py-3 text-sm text-[#873d35]">{saveMutation.error.message}</div>}
        {optionsQuery.isError && <div role="alert" className="mb-5 rounded-xl border border-[#e7c990] bg-[#fff9ed] px-4 py-3 text-sm text-[#755922]">Vereadores e eventos não puderam ser carregados. Seus dados continuam nesta tela; tente novamente antes de salvar. <button type="button" className="ml-2 font-semibold underline" onClick={() => optionsQuery.refetch()}>Tentar novamente</button></div>}

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_350px]">
          <main className="min-w-0 space-y-6">
            <section className="rounded-2xl border border-[#dfe5de] bg-[#fffefa] p-5 shadow-[0_10px_35px_rgba(45,72,54,.04)] sm:p-8">
              <div className="mb-6 flex items-center gap-3">
                <div className="grid h-10 w-10 place-items-center rounded-xl bg-[#eaf0e8] text-[#315f4a]"><FileText className="h-5 w-5" /></div>
                <div><p className="text-xs font-bold uppercase tracking-[.15em] text-[#7a8b7e]">01 · Pauta</p><h2 className="text-lg font-semibold">O que aconteceu?</h2></div>
              </div>
              <div className="space-y-5">
                <div>
                  <Label htmlFor="title">Título da notícia <span className="text-[#a2483e]">*</span></Label>
                  <Input id="title" {...form.register("title")} onChange={(event) => {
                    form.setValue("title", event.target.value, { shouldValidate: true });
                    if (!news) form.setValue("slug", slugify(event.target.value), { shouldValidate: true });
                  }} placeholder="Ex.: Câmara aprova melhorias para o bairro..." className="mt-1.5 h-14 rounded-xl border-[#d7ded8] text-lg font-medium" />
                  {form.formState.errors.title && <p className="mt-1 text-xs text-[#a2483e]">{form.formState.errors.title.message}</p>}
                </div>
                <div>
                  <Label htmlFor="excerpt">Resumo</Label>
                  <Textarea id="excerpt" {...form.register("excerpt")} placeholder="Uma síntese clara para apresentar a notícia na página inicial." rows={3} maxLength={500} className="mt-1.5 resize-y rounded-xl border-[#d7ded8]" />
                  <div className="mt-1 flex justify-between text-xs text-[#7c8980]"><span>{form.formState.errors.excerpt?.message || "Prefira uma frase direta, com o principal fato."}</span><span>{(form.watch("excerpt") || "").length}/500</span></div>
                </div>
                <div className="grid gap-5 md:grid-cols-2">
                  <div>
                    <Label htmlFor="slug">Endereço da notícia</Label>
                    <div className="mt-1.5 flex h-11 items-center rounded-xl border border-[#d7ded8] bg-[#f8faf6] px-3">
                      <span className="mr-1 text-xs text-[#87948a]">/noticias/</span><input id="slug" {...form.register("slug")} className="min-w-0 flex-1 bg-transparent text-sm outline-none" />
                    </div>
                    {form.formState.errors.slug && <p className="mt-1 text-xs text-[#a2483e]">{form.formState.errors.slug.message}</p>}
                  </div>
                  <div>
                    <Label>Categoria</Label>
                    <Select value={String(form.watch("categoryId") ?? "none")} onValueChange={(value) => { if (value) form.setValue("categoryId", value === "none" ? null : Number(value)); }}>
                      <SelectTrigger className={fieldClass}><SelectValue placeholder="Escolha uma categoria" /></SelectTrigger>
                      <SelectContent><SelectItem value="none">Sem categoria</SelectItem>{categories.map((category) => <SelectItem key={category.id} value={String(category.id)}>{category.name}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-[#dfe5de] bg-[#fffefa] p-5 shadow-[0_10px_35px_rgba(45,72,54,.04)] sm:p-8">
              <div className="mb-5 flex items-center justify-between">
                <div className="flex items-center gap-3"><div className="grid h-10 w-10 place-items-center rounded-xl bg-[#f5eee0] text-[#9a7132]"><FileText className="h-5 w-5" /></div><div><p className="text-xs font-bold uppercase tracking-[.15em] text-[#7a8b7e]">02 · Reportagem</p><h2 className="text-lg font-semibold">Conteúdo</h2></div></div>
                <span className="hidden text-xs text-[#819087] sm:inline">Use documentos e galerias no corpo do texto</span>
              </div>
              <div className="overflow-hidden rounded-xl border border-[#d7ded8] bg-white">
                <FlowbiteEditor content={content} onChange={(value) => { setContent(value); form.setValue("content", value, { shouldValidate: true }); }} placeholder="Escreva a reportagem. Você pode inserir imagens, galerias e documentos ao longo do texto." enableNewsMedia onMediaBusyChange={setMediaBusy} />
              </div>
              {form.formState.errors.content && <p className="mt-2 text-xs text-[#a2483e]">{form.formState.errors.content.message}</p>}
            </section>
          </main>

          <aside className="space-y-5">
            <section className="rounded-2xl border border-[#dfe5de] bg-[#fffefa] p-5 shadow-[0_10px_35px_rgba(45,72,54,.04)]">
              <div className="mb-4 flex items-center gap-3"><div className="grid h-9 w-9 place-items-center rounded-xl bg-[#eaf0e8] text-[#315f4a]"><Users className="h-4 w-4" /></div><div><p className="text-xs font-bold uppercase tracking-[.13em] text-[#7a8b7e]">Conexões</p><h2 className="font-semibold">Pessoas e evento</h2></div></div>
              <div className="space-y-4">
                <div>
                  <Label htmlFor="councilor-search">Vereadores relacionados</Label>
                  <div className="relative mt-1.5"><Search className="absolute left-3 top-3 h-4 w-4 text-[#839087]" /><Input id="councilor-search" value={councilorSearch} onChange={(e) => setCouncilorSearch(e.target.value)} placeholder="Buscar por nome ou partido" className="h-10 rounded-xl border-[#d7ded8] pl-9" /></div>
                  {selectedCouncilors.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{selectedCouncilors.map((person) => <Badge key={person.id} variant="secondary" className="gap-1 rounded-lg bg-[#eaf0e8] text-[#315f4a]">{person.name}<button type="button" onClick={() => toggleCouncilor(person.id)} aria-label={`Remover ${person.name}`}><X className="h-3 w-3" /></button></Badge>)}</div>}
                  <div className="mt-2 max-h-44 space-y-1 overflow-auto rounded-xl border border-[#e3e8e2] p-1.5" aria-label="Selecionar vereadores">
                    {optionsQuery.isLoading ? <p className="px-2 py-3 text-sm text-[#7c8980]">Carregando vereadores…</p> : filteredCouncilors.length ? filteredCouncilors.map((person) => <button key={person.id} type="button" onClick={() => toggleCouncilor(person.id)} aria-pressed={councilorIds.includes(person.id)} className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm transition-colors hover:bg-[#f1f5ef]">
                      {person.profileImageUrl ? <img src={person.profileImageUrl} alt="" className="h-8 w-8 rounded-full object-cover" /> : <span className="grid h-8 w-8 place-items-center rounded-full bg-[#e8eee7] text-xs font-semibold text-[#315f4a]">{person.name.slice(0, 1)}</span>}
                      <span className="min-w-0 flex-1 truncate font-medium">{person.name}<span className="ml-1 text-xs text-[#859188]">{person.partido}</span></span>{councilorIds.includes(person.id) && <Check className="h-4 w-4 text-[#315f4a]" />}
                    </button>) : <p className="px-2 py-3 text-sm text-[#7c8980]">{optionsQuery.data?.councilors.length ? "Nenhum resultado para esta busca." : "Nenhum vereador disponível."}</p>}
                  </div>
                  <p className="mt-1 text-xs text-[#7c8980]">Selecione todas as pessoas citadas na pauta.</p>
                </div>

                <div className="border-t border-[#e8ece7] pt-4">
                  <Label htmlFor="event-search">Evento relacionado <span className="font-normal text-[#87948a]">(opcional)</span></Label>
                  {selectedEvent && <div className="mt-2 flex items-start gap-2 rounded-xl bg-[#f4f2e9] p-3 text-sm"><CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-[#9a7132]" /><div className="min-w-0 flex-1"><p className="font-medium">{selectedEvent.category} nº {selectedEvent.eventNumber}</p><p className="truncate text-xs text-[#78847b]">{selectedEvent.location} · {new Date(selectedEvent.eventDate).toLocaleDateString("pt-BR")}</p></div><button type="button" aria-label="Remover evento relacionado" onClick={() => setEventId(null)}><X className="h-4 w-4" /></button></div>}
                  <div className="relative mt-2"><Search className="absolute left-3 top-3 h-4 w-4 text-[#839087]" /><Input id="event-search" value={eventSearch} onChange={(e) => setEventSearch(e.target.value)} placeholder="Buscar evento, local ou número" className="h-10 rounded-xl border-[#d7ded8] pl-9" /></div>
                  <div className="mt-2 max-h-44 space-y-1 overflow-auto rounded-xl border border-[#e3e8e2] p-1.5">
                    {optionsQuery.isLoading ? <p className="px-2 py-3 text-sm text-[#7c8980]">Carregando eventos…</p> : filteredEvents.length ? filteredEvents.map((item) => <button key={item.id} type="button" onClick={() => setEventId(item.id)} aria-pressed={eventId === item.id} className="flex w-full items-start gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-[#f1f5ef]"><CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-[#9a7132]" /><span className="min-w-0 flex-1"><span className="block truncate font-medium">{item.category} nº {item.eventNumber}</span><span className="block truncate text-xs text-[#859188]">{item.location} · {new Date(item.eventDate).toLocaleDateString("pt-BR")}</span></span>{eventId === item.id && <Check className="h-4 w-4 text-[#315f4a]" />}</button>) : <p className="px-2 py-3 text-sm text-[#7c8980]">{optionsQuery.data?.events.length ? "Nenhum resultado para esta busca." : "Nenhum evento disponível."}</p>}
                  </div>
                  <p className="mt-1 text-xs text-[#7c8980]">Uma notícia pode estar ligada a um único evento.</p>
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-[#dfe5de] bg-[#fffefa] p-5 shadow-[0_10px_35px_rgba(45,72,54,.04)]">
              <div className="mb-4 flex items-center gap-3"><div className="grid h-9 w-9 place-items-center rounded-xl bg-[#f2ece5] text-[#8d6641]"><ImageIcon className="h-4 w-4" /></div><div><p className="text-xs font-bold uppercase tracking-[.13em] text-[#7a8b7e]">Apresentação</p><h2 className="font-semibold">Imagem de capa</h2></div></div>
              <Label htmlFor="cover" className="sr-only">Selecionar imagem de capa</Label>
              <input id="cover" type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                if (file.size > 5 * 1024 * 1024) { toast({ title: "Imagem muito grande", description: "O limite para a capa é 5 MB.", variant: "destructive" }); return; }
                setCoverFile(file); setCoverPreview(URL.createObjectURL(file));
              }} />
              {coverPreview ? <div className="group relative overflow-hidden rounded-xl"><img src={coverPreview} alt="Prévia da imagem de capa" className="aspect-[16/9] w-full object-cover" /><button type="button" onClick={() => { setCoverFile(null); setCoverPreview(""); }} aria-label="Remover imagem de capa" className="absolute right-2 top-2 rounded-full bg-[#20352a]/80 p-2 text-white"><Trash2 className="h-4 w-4" /></button></div> : <label htmlFor="cover" className="flex cursor-pointer flex-col items-center rounded-xl border border-dashed border-[#b9c6ba] bg-[#f7f9f5] px-4 py-8 text-center transition hover:bg-[#eef3ec]"><ImageIcon className="mb-2 h-6 w-6 text-[#68806f]" /><span className="text-sm font-medium">Adicionar imagem</span><span className="mt-1 text-xs text-[#7c8980]">JPG, PNG ou WebP · até 5 MB</span></label>}
              {coverPreview && <label htmlFor="cover" className="mt-2 block cursor-pointer text-center text-xs font-semibold text-[#315f4a]">Trocar imagem</label>}
            </section>

            <section className="rounded-2xl border border-[#dfe5de] bg-[#fffefa] p-5 shadow-[0_10px_35px_rgba(45,72,54,.04)]">
              <div className="mb-4 flex items-center gap-3"><div className="grid h-9 w-9 place-items-center rounded-xl bg-[#eaf0e8] text-[#315f4a]"><ChevronDown className="h-4 w-4" /></div><div><p className="text-xs font-bold uppercase tracking-[.13em] text-[#7a8b7e]">Publicação</p><h2 className="font-semibold">Status e organização</h2></div></div>
              <div className="space-y-4">
                <div><Label>Status</Label><Select value={form.watch("status")} onValueChange={(value) => { if (["draft", "published", "archived"].includes(value)) form.setValue("status", value as FormValues["status"]); }}><SelectTrigger className={fieldClass}><SelectValue /></SelectTrigger><SelectContent><SelectItem value="draft">Rascunho</SelectItem><SelectItem value="published">Publicado</SelectItem><SelectItem value="archived">Arquivado</SelectItem></SelectContent></Select></div>
                <div className="flex items-center justify-between rounded-xl bg-[#f6f8f4] px-3 py-3"><div><Label htmlFor="featured" className="cursor-pointer">Destaque no portal</Label><p className="text-xs text-[#7c8980]">Dar mais visibilidade à notícia</p></div><Switch id="featured" checked={Boolean(form.watch("featured"))} onCheckedChange={(checked) => form.setValue("featured", checked)} /></div>
                <div><Label htmlFor="publishedAt">Data de publicação</Label><Input id="publishedAt" type="datetime-local" {...form.register("publishedAt")} className={fieldClass} /></div>
                <div>
                  <Label htmlFor="tag-input">Tags</Label>
                  <div className="mt-1.5 flex gap-2"><Input id="tag-input" value={currentTag} onChange={(e) => setCurrentTag(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); const tag = currentTag.trim(); if (tag && !form.getValues("tags").includes(tag)) form.setValue("tags", [...form.getValues("tags"), tag]); setCurrentTag(""); } }} placeholder="Ex.: educação" className="h-10 rounded-xl border-[#d7ded8]" /><Button type="button" variant="outline" size="icon" aria-label="Adicionar tag" onClick={() => { const tag = currentTag.trim(); if (tag && !form.getValues("tags").includes(tag)) form.setValue("tags", [...form.getValues("tags"), tag]); setCurrentTag(""); }}><Plus className="h-4 w-4" /></Button></div>
                  <div className="mt-2 flex flex-wrap gap-1.5">{form.watch("tags").map((tag) => <Badge key={tag} variant="outline" className="gap-1 rounded-lg border-[#d7ded8]">{tag}<button type="button" aria-label={`Remover tag ${tag}`} onClick={() => form.setValue("tags", form.getValues("tags").filter((value) => value !== tag))}><X className="h-3 w-3" /></button></Badge>)}</div>
                </div>
              </div>
            </section>

            {news && <section className="rounded-2xl border border-[#dfe5de] bg-[#fffefa] p-5">
              <div className="mb-4 flex items-center gap-3"><Link2 className="h-4 w-4 text-[#68806f]" /><div><p className="text-xs font-bold uppercase tracking-[.13em] text-[#7a8b7e]">Busca</p><h2 className="font-semibold">SEO</h2></div></div>
              <div className="space-y-3"><div><Label htmlFor="metaTitle">Título para buscadores</Label><Input id="metaTitle" {...form.register("metaTitle")} className={fieldClass} /></div><div><Label htmlFor="metaDescription">Descrição para buscadores</Label><Textarea id="metaDescription" {...form.register("metaDescription")} rows={3} className="mt-1.5 rounded-xl border-[#d7ded8]" /></div></div>
            </section>}
            <div className="flex gap-2 sm:hidden"><Button type="button" variant="outline" onClick={onSuccess} className="flex-1 rounded-xl">Cancelar</Button><Button type="submit" disabled={saveMutation.isPending || mediaBusy || optionsQuery.isPending || optionsQuery.isError} className="flex-1 rounded-xl bg-[#315f4a]">{saveMutation.isPending ? "Salvando…" : "Salvar notícia"}</Button></div>
          </aside>
        </div>
      </div>
    </form>
  );
}
