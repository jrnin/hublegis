import { useState, useEffect } from "react";
import { useParams, useLocation } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { queryClient } from "@/lib/queryClient";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Separator } from "@/components/ui/separator";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Document, LegislativeActivity, Event, ActivityDocumentSetting } from "@shared/schema";
import { formatDate } from "@/utils/formatters";
import { File, FileCheck, Upload, History } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { SimpleFileUploader } from "@/components/SimpleFileUploader";
import { LinkedDocuments } from "@/components/documents/LinkedDocuments";
import { comparePortugueseAlphabetically } from "@shared/activityDocumentOptions";
import { MAX_LEGISLATIVE_FILE_BYTES } from "@shared/legislativeFileLimits";

const formSchema = z.object({
  documentNumber: z.coerce.number().int().positive({ message: "Número do documento deve ser positivo" }).optional(),
  documentType: z.string().min(1, { message: "Tipo de documento é obrigatório" }),
  category: z.string().optional(),
  documentDate: z.string().refine((val) => !isNaN(Date.parse(val)), { message: "Data inválida" }),
  authorType: z.string().min(1, { message: "Tipo de autor é obrigatório" }),
  authorId: z.string().optional(),
  description: z.string().min(3, { message: "Descrição é obrigatória" }),
  status: z.string().min(1, { message: "Situação é obrigatória" }),
  exercicio: z.string().min(1, { message: "Exercício é obrigatório" }),
  activityId: z.coerce.number().optional(),
  eventId: z.coerce.number().optional(),
  parentDocumentId: z.coerce.number().optional(),
  file: z.any().optional(),
});

type FormData = z.infer<typeof formSchema>;

export default function DocumentForm() {
  const [location, navigate] = useLocation();
  const params = useParams();
  const documentId = params.id;
  const isEditing = !!documentId;
  const { toast } = useToast();
  const [formFile, setFormFile] = useState<File | null>(null);
  const [uploadedFileURL, setUploadedFileURL] = useState<string>("");
  const [uploadedFileName, setUploadedFileName] = useState<string>("");
  const [uploadedFileMimeType, setUploadedFileMimeType] = useState<string>("");
  const [documentHistory, setDocumentHistory] = useState<Document[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [createdDocumentId, setCreatedDocumentId] = useState<number | null>(null);
  
  // Pegar eventId da URL (se presente)
  const urlParams = new URLSearchParams(window.location.search);
  const eventIdFromUrl = urlParams.get('eventId');

  const { data: document, isLoading: documentLoading } = useQuery<Document>({
    queryKey: [`/api/documents/${documentId}`],
    enabled: !!documentId,
  });

  const { data: activities = [] } = useQuery<LegislativeActivity[]>({
    queryKey: ["/api/activities"],
  });

  const { data: events = [] } = useQuery<Event[]>({
    queryKey: ["/api/events"],
  });

  const { data: documents = [] } = useQuery<Document[] | { documents?: Document[] }, Error, Document[]>({
    queryKey: ["/api/documents"],
    select: (response) => {
      const availableDocuments = Array.isArray(response)
        ? response
        : response?.documents ?? [];
      return availableDocuments.filter((doc) => doc.id !== Number(documentId));
    },
  });

  const { data: councilors = [] } = useQuery({
    queryKey: ["/api/councilors"],
  });

  const { data: settingList = [], isSuccess: settingsLoaded } = useQuery<ActivityDocumentSetting[]>({
    queryKey: ["/api/activity-document-settings"],
  });

  // Fetch document history if editing
  useEffect(() => {
    if (documentId) {
      const fetchHistory = async () => {
        try {
          const response = await fetch(`/api/documents/${documentId}/history`);
          if (response.ok) {
            const history = await response.json();
            setDocumentHistory(history);
          }
        } catch (error) {
          console.error("Error fetching document history:", error);
        }
      };
      
      fetchHistory();
    }
  }, [documentId]);

  const form = useForm<FormData>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      documentNumber: 0,
      documentType: "",
      category: "",
      documentDate: new Date().toISOString().split('T')[0],
      authorType: "",
      authorId: "",
      description: "",
      status: "",
      exercicio: "2026",
      activityId: undefined,
      eventId: eventIdFromUrl ? Number(eventIdFromUrl) : undefined,
      parentDocumentId: undefined,
      file: undefined,
    }
  });

  useEffect(() => {
    if (document) {
      form.reset({
        documentNumber: document.documentNumber,
        documentType: document.documentType || "",
        category: document.category || "",
        documentDate: document.documentDate ? new Date(document.documentDate).toISOString().split('T')[0] : "",
        authorType: document.authorType || "",
        authorId: document.authorType === "Vereador" ? String(document.activityId) : "",
        description: document.description || "",
        status: document.status || "",
        exercicio: (document as any).exercicio || "2026",
        activityId: document.activityId ?? undefined,
        eventId: document.eventId ?? undefined,
        parentDocumentId: document.parentDocumentId ?? undefined,
        file: undefined,
      });
    }
  }, [document, form]);

  const createMutation = useMutation({
    mutationFn: async (data: FormData) => {
      // Use Object Storage approach
      const payload = {
        documentNumber: data.documentNumber || undefined,
        documentType: data.documentType,
        category: data.category || undefined,
        documentDate: data.documentDate,
        authorType: data.authorType,
        authorId: data.authorId,
        description: data.description,
        status: data.status,
        exercicio: data.exercicio,
        activityId: data.activityId !== 0 ? data.activityId : undefined,
        eventId: data.eventId !== 0 ? data.eventId : undefined,
        parentDocumentId: data.parentDocumentId !== 0 ? data.parentDocumentId : undefined,
        uploadedFileURL: uploadedFileURL || undefined,
        originalFileName: uploadedFileName || undefined,
        mimeType: uploadedFileMimeType || formFile?.type || 'application/pdf'
      };
      
      const response = await apiRequest("POST", "/api/documents", payload);
      return await response.json();
    },
    onSuccess: (data) => {
      toast({
        title: "Documento criado",
        description: "O documento foi criado com sucesso.",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/documents"] });
      queryClient.invalidateQueries({ queryKey: ["/api/document-links"] });
      setCreatedDocumentId(data.id);
      form.reset({
        documentNumber: 0,
        documentType: "",
        category: "",
        documentDate: new Date().toISOString().split('T')[0],
        authorType: "",
        authorId: "",
        description: "",
        status: "",
        exercicio: "2026",
        activityId: undefined,
        eventId: eventIdFromUrl ? Number(eventIdFromUrl) : undefined,
        parentDocumentId: undefined,
        file: undefined,
      });
      setFormFile(null);
      setUploadedFileURL("");
      setUploadedFileName("");
      setUploadedFileMimeType("");
    },
    onError: (error: Error) => {
      toast({
        variant: "destructive",
        title: "Erro ao criar documento",
        description: error.message,
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (data: FormData) => {
      // Use Object Storage approach
      const payload = {
        documentNumber: data.documentNumber || undefined,
        documentType: data.documentType,
        category: data.category || null,
        documentDate: data.documentDate,
        authorType: data.authorType,
        authorId: data.authorId,
        description: data.description,
        status: data.status,
        exercicio: data.exercicio,
        activityId: data.activityId || null,
        eventId: data.eventId !== 0 ? data.eventId : undefined,
        parentDocumentId: data.parentDocumentId || null,
        uploadedFileURL: uploadedFileURL || undefined,
        originalFileName: uploadedFileName || undefined,
        mimeType: uploadedFileMimeType || formFile?.type || 'application/pdf'
      };
      
      return apiRequest("PUT", `/api/documents/${documentId}`, payload);
    },
    onSuccess: () => {
      toast({
        title: "Documento atualizado",
        description: "As informações do documento foram atualizadas com sucesso.",
      });
      navigate("/documents");
      queryClient.invalidateQueries({ queryKey: ["/api/documents"] });
      queryClient.invalidateQueries({ queryKey: ["/api/document-links"] });
      queryClient.invalidateQueries({ queryKey: [`/api/documents/${documentId}`] });
    },
    onError: (error: Error) => {
      toast({
        variant: "destructive",
        title: "Erro ao atualizar documento",
        description: error.message,
      });
    },
  });

  const onSubmit = (data: FormData) => {
    if (isEditing) {
      updateMutation.mutate(data);
    } else {
      createMutation.mutate(data);
    }
  };

  // File upload is now handled by SimpleFileUploader component

  const defaultDocumentTypes = [
    "Pauta", 
    "Portaria",
    "Decreto", 
    "Decreto Legislativo",
    "Projeto de Decreto Legislativo",
    "Lei Complementar", 
    "Emenda à Lei Orgânica",
    "Oficio",
    "Parecer",
    "Ata",
    "Lista de Presença",
    "Controle Interno",
    "Estatuto",
    "Lei Orgânica",
    "Estrutura Organizacional",
    "Audiência Pública",
    "Ato da Mesa",
    "Pareceres",
    "Regimento Interno"
  ];

  const authorTypes = [
    "Legislativo",
    "Executivo"
  ];

  const defaultDocumentStatuses = [
    "Vigente",
    "Revogada",
    "Alterada",
    "Suspenso"
  ];

  const getStatusBadgeClass = (status: string) => {
    const statusMap: Record<string, string> = {
      "Vigente": "bg-green-100 text-green-800",
      "Revogada": "bg-red-100 text-red-800",
      "Alterada": "bg-yellow-100 text-yellow-800",
      "Suspenso": "bg-purple-100 text-purple-800"
    };
    
    return statusMap[status] || "bg-gray-100 text-gray-800";
  };

  const documentTypes = settingsLoaded
    ? settingList.filter(item => item.module === "document" && item.settingType === "type").map(item => item.value).sort(comparePortugueseAlphabetically)
    : [...defaultDocumentTypes].sort(comparePortugueseAlphabetically);
  const documentCategories = Array.from(new Set([
      ...(settingsLoaded
        ? settingList.filter(item => item.module === "document" && item.settingType === "category").map(item => item.value)
        : []),
      ...(document?.category ? [document.category] : []),
    ])).sort(comparePortugueseAlphabetically);
  const documentStatuses = settingsLoaded
    ? settingList.filter(item => item.module === "document" && item.settingType === "status").sort((a, b) => a.sortOrder - b.sortOrder).map(item => item.value)
    : defaultDocumentStatuses;
  const documentExercises = settingsLoaded
    ? settingList.filter(item => item.module === "document" && item.settingType === "exercise").sort((a, b) => a.sortOrder - b.sortOrder).map(item => item.value)
    : ["2026", "2025", "2024", "2023", "2022"];

  if (documentLoading) {
    return <div className="flex justify-center items-center h-96">Carregando...</div>;
  }

  return (
    <div className="container px-4 sm:px-6 lg:px-8 mx-auto py-8">
      {createdDocumentId && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-green-200 bg-green-50 p-4">
          <div>
            <p className="font-medium text-green-900">Documento cadastrado com sucesso.</p>
            <p className="text-sm text-green-800">Você pode continuar incluindo novos documentos ou consultar o cadastro realizado.</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => navigate(`/documents/${createdDocumentId}`)}>
              Ver documento
            </Button>
            <Button onClick={() => setCreatedDocumentId(null)}>
              Cadastrar outro documento
            </Button>
          </div>
        </div>
      )}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">
          {isEditing ? "Editar Documento" : "Novo Documento"}
        </h1>
        <div className="flex space-x-2">
          {isEditing && documentHistory.length > 0 && (
            <Button 
              variant="outline" 
              onClick={() => setShowHistory(!showHistory)}
            >
              <History className="mr-2 h-4 w-4" />
              {showHistory ? "Ocultar Histórico" : "Ver Histórico"}
            </Button>
          )}
          <Button variant="outline" onClick={() => navigate("/documents")}>
            Voltar
          </Button>
        </div>
      </div>
      
      {showHistory && documentHistory.length > 0 && (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Histórico do Documento</CardTitle>
            <CardDescription>
              Veja todas as versões e alterações deste documento
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {documentHistory.map((historyDoc, index) => (
                <div key={historyDoc.id} className="flex items-start p-3 border rounded-md bg-gray-50">
                  <div className="mr-3 bg-primary-100 p-2 rounded-full">
                    <File className="h-5 w-5 text-primary" />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-medium">{historyDoc.documentType} Nº {historyDoc.documentNumber}</h4>
                      <Badge className={getStatusBadgeClass(historyDoc.status)}>
                        {historyDoc.status}
                      </Badge>
                    </div>
                    <p className="text-sm text-muted-foreground mt-1">{historyDoc.description}</p>
                    <div className="flex justify-between mt-2">
                      <span className="text-xs text-muted-foreground">
                        Criado em: {historyDoc.createdAt ? formatDate(historyDoc.createdAt.toString()) : ""}
                      </span>
                      {historyDoc.fileName && (
                        <a 
                          href={`/api/files/documents/${historyDoc.id}`} 
                          target="_blank" 
                          rel="noopener noreferrer"
                          className="text-xs text-primary hover:underline flex items-center"
                        >
                          <File className="h-3 w-3 mr-1" />
                          {historyDoc.fileName}
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
      
      <Card>
        <CardHeader>
          <CardTitle>{isEditing ? "Editar Documento" : "Cadastro"}</CardTitle>
          <CardDescription>
            {isEditing 
              ? "Altere as informações do documento nos campos abaixo." 
              : "Preencha os campos abaixo para criar um novo documento."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              <div className="space-y-2">
                <h3 className="text-lg font-medium">Informações Básicas</h3>
                <Separator />
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <FormField
                  control={form.control}
                  name="documentNumber"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Número do Documento</FormLabel>
                      <FormControl>
                        <Input type="number" placeholder="0" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                
                <FormField
                  control={form.control}
                  name="documentType"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Tipo do Documento</FormLabel>
                      <Select 
                        onValueChange={field.onChange} 
                        defaultValue={field.value}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Selecione o tipo" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {documentTypes.map((type) => (
                            <SelectItem key={type} value={type}>
                              {type}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="category"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Categoria</FormLabel>
                      <Select
                        value={field.value || "none"}
                        onValueChange={(value) => field.onChange(value === "none" ? "" : value)}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Selecione uma categoria (opcional)" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="none">Sem categoria</SelectItem>
                          {documentCategories.map((category) => (
                            <SelectItem key={category} value={category}>{category}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormDescription>Campo opcional para classificar este documento.</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                
                <FormField
                  control={form.control}
                  name="documentDate"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Data do Documento</FormLabel>
                      <FormControl>
                        <Input type="date" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="exercicio"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Exercício</FormLabel>
                      <Select
                        onValueChange={field.onChange}
                        value={field.value}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Selecione o exercício" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {documentExercises.map((year) => (
                            <SelectItem key={year} value={year}>
                              {year}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <FormField
                  control={form.control}
                  name="authorType"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Tipo de Autor</FormLabel>
                      <Select 
                        onValueChange={field.onChange} 
                        defaultValue={field.value}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Selecione o tipo" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {authorTypes.map((type) => (
                            <SelectItem key={type} value={type}>
                              {type}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                
                <FormField
                  control={form.control}
                  name="authorId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Vereador Autor</FormLabel>
                      <Select 
                        onValueChange={field.onChange} 
                        defaultValue={field.value}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Selecione o vereador" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="none">Nenhum vereador selecionado</SelectItem>
                          {Array.isArray(councilors) && councilors.map((councilor: any) => (
                            <SelectItem key={councilor.id} value={councilor.id}>
                              {councilor.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormDescription>
                        Selecione o vereador autor do documento (opcional)
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                
                <FormField
                  control={form.control}
                  name="status"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Situação do Documento</FormLabel>
                      <Select 
                        onValueChange={field.onChange} 
                        defaultValue={field.value}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Selecione a situação" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {documentStatuses.map((status) => (
                            <SelectItem key={status} value={status}>
                              {status}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              
              <div>
                <FormField
                  control={form.control}
                  name="description"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Descrição</FormLabel>
                      <FormControl>
                        <Textarea 
                          placeholder="Descreva o documento brevemente" 
                          className="h-24 resize-none"
                          {...field} 
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              
              <div className="space-y-2">
                <h3 className="text-lg font-medium">Relações</h3>
                <Separator />
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="activityId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Atividade Relacionada</FormLabel>
                      <Select 
                        onValueChange={(value) => { if (value) field.onChange(value === "0" ? undefined : Number(value)); }}
                        value={field.value?.toString() ?? "0"}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Selecione uma atividade (opcional)" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="0">Nenhuma</SelectItem>
                          {activities.map((activity) => (
                            <SelectItem key={activity.id} value={activity.id.toString()}>
                              {activity.activityType} Nº {activity.activityNumber} - {activity.activityDate ? formatDate(activity.activityDate.toString()) : ""}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormDescription>
                        Atividade legislativa que está vinculada a este documento
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                
                <FormField
                  control={form.control}
                  name="eventId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Evento Relacionado</FormLabel>
                      <Select 
                        onValueChange={field.onChange} 
                        defaultValue={field.value?.toString()}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Selecione um evento (opcional)" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="0">Nenhum</SelectItem>
                          {events.map((event) => (
                            <SelectItem key={event.id} value={event.id.toString()}>
                              Sessão {event.category} Nº {event.eventNumber} - {event.eventDate ? formatDate(event.eventDate.toString()) : ""}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormDescription>
                        Evento legislativo que está relacionado a este documento
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="parentDocumentId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Documento de Origem</FormLabel>
                      <Select 
                        onValueChange={(value) => { if (value) field.onChange(value === "0" ? undefined : Number(value)); }}
                        value={field.value?.toString() ?? "0"}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Selecione um documento (opcional)" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="0">Nenhum</SelectItem>
                          {documents.map((doc) => (
                            <SelectItem key={doc.id} value={doc.id.toString()}>
                              {doc.documentType} Nº {doc.documentNumber} - {doc.documentDate ? formatDate(doc.documentDate.toString()) : ""}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormDescription>
                        Documento que originou este (se for alteração ou resposta)
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              
              <div className="space-y-2">
                <h3 className="text-lg font-medium">Arquivo</h3>
                <Separator />
              </div>
              
              <div className="space-y-2">
                <SimpleFileUploader
                  onUploadFile={async (file) => {
                    const body = new FormData();
                    body.append("file", file);
                    const response = await fetch("/api/documents/upload", {
                      method: "POST",
                      credentials: "include",
                      body,
                    });
                    const data = await response.json().catch(() => ({}));
                    if (!response.ok) {
                      throw new Error(data.message || "Não foi possível enviar o documento.");
                    }
                    return { fileUrl: data.filePath, fileName: data.fileName, mimeType: data.mimeType };
                  }}
                  onUploadComplete={(fileUrl, fileName, file, mimeType) => {
                    setUploadedFileURL(fileUrl);
                    setUploadedFileName(fileName);
                    setUploadedFileMimeType(mimeType || file?.type || "");
                    setFormFile(file || ({name: fileName} as File));
                  }}
                  maxFileSize={MAX_LEGISLATIVE_FILE_BYTES}
                  acceptedTypes=".pdf,.doc,.docx,.txt"
                  className="w-full"
                />
                
                {isEditing && document?.fileName && !uploadedFileName && (
                  <div className="flex items-center space-x-2 text-sm mt-2">
                    <File className="h-4 w-4 text-primary" />
                    <a 
                      href={`/api/files/documents/${documentId}`} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="text-primary hover:underline"
                    >
                      {document.fileName}
                    </a>
                    <span className="text-xs text-muted-foreground">(atual)</span>
                  </div>
                )}
              </div>
              
              <div className="flex justify-end space-x-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => navigate("/documents")}
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={createMutation.isPending || updateMutation.isPending}
                >
                  {(createMutation.isPending || updateMutation.isPending) && (
                    <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                  )}
                  {isEditing ? "Atualizar Documento" : "Criar Documento"}
                </Button>
                {!isEditing && (
                  <Button
                    type="submit"
                    variant="secondary"
                    disabled={createMutation.isPending}
                  >
                    Salvar e cadastrar outro
                  </Button>
                )}
              </div>
            </form>
          </Form>
        </CardContent>
      </Card>
      {isEditing && <LinkedDocuments kind="document" id={Number(documentId)} />}
    </div>
  );
}