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
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { LegislativeActivity, Event, User, ActivityDocumentSetting } from "@shared/schema";
import { formatDate } from "@/utils/formatters";
import { File, FileCheck, Upload, FileText, Loader2 } from "lucide-react";
import { SimpleFileUploader } from "@/components/SimpleFileUploader";
import { LinkedDocuments } from "@/components/documents/LinkedDocuments";
import { comparePortugueseAlphabetically } from "@shared/activityDocumentOptions";
import { MAX_LEGISLATIVE_FILE_BYTES } from "@shared/legislativeFileLimits";
import {
  getActivityMutationErrorMessage,
  replaceActivityInList,
} from "./activityCache";

const formSchema = z.object({
  activityNumber: z.coerce.number().int().positive({ message: "Número da atividade deve ser positivo" }),
  activityDate: z.string().refine((val) => !isNaN(Date.parse(val)), { message: "Data inválida" }),
  description: z.string().min(3, { message: "Descrição é obrigatória" }),
  eventId: z.coerce.number().int().positive().optional(),
  activityType: z.string().min(1, { message: "Tipo de atividade é obrigatório" }),
  situacao: z.string().min(1, { message: "Situação é obrigatória" }),
  regimeTramitacao: z.string().min(1, { message: "Regime de Tramitação é obrigatório" }),
  exercicio: z.string().min(1, { message: "Exercício é obrigatório" }),
  approvalType: z.string().optional(),
  authorIds: z.array(z.string()).min(1, { message: "Pelo menos um autor deve ser selecionado" }),
  file: z.any().optional(),
});

type FormData = z.infer<typeof formSchema>;

export default function ActivityForm() {
  const [_, navigate] = useLocation();
  const params = useParams();
  const activityId = params.id;
  const isEditing = !!activityId;
  const { toast } = useToast();
  const [formFile, setFormFile] = useState<File | null>(null);
  const [uploadedFileURL, setUploadedFileURL] = useState<string>("");
  const [uploadedFileName, setUploadedFileName] = useState<string>("");
  const [uploadedFileMimeType, setUploadedFileMimeType] = useState<string>("");
  const [attachmentUploading, setAttachmentUploading] = useState(false);
  const [ocrProcessing, setOcrProcessing] = useState(false);
  const [ocrFile, setOcrFile] = useState<File | null>(null);
  const [createdActivityId, setCreatedActivityId] = useState<number | null>(null);

  // Definir um tipo personalizado para a data da atividade que pode ser uma string
  interface ActivityWithStringDate extends Omit<LegislativeActivity, 'activityDate'> {
    activityDate: string;
  }

  const { data: activity, isLoading: activityLoading } = useQuery<ActivityWithStringDate>({
    queryKey: [`/api/activities/${activityId}`],
    enabled: !!activityId,
  });

  const { data: events = [] } = useQuery<Event[]>({
    queryKey: ["/api/events"],
  });

  const { data: users = [] } = useQuery<User[]>({
    queryKey: ["/api/users"],
  });

  const { data: settingList = [], isSuccess: settingsLoaded } = useQuery<ActivityDocumentSetting[]>({
    queryKey: ["/api/activity-document-settings"],
  });

  // Filter councilors and executives for authorship
  const authors = users.filter(user => user.role === "councilor" || user.role === "executive");

  const form = useForm<FormData>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      activityNumber: 0,
      activityDate: new Date().toISOString().split('T')[0],
      description: "",
      eventId: undefined,
      activityType: "",
      situacao: "Aguardando Análise",
      regimeTramitacao: "Ordinária",
      exercicio: "2026",
      approvalType: "",
      authorIds: [],
      file: undefined,
    }
  });

  useEffect(() => {
    if (activity) {
      form.reset({
        activityNumber: activity.activityNumber,
        activityDate: activity.activityDate 
          ? activity.activityDate.split('T')[0] 
          : "",
        description: activity.description || "",
        eventId: activity.eventId || undefined,
        activityType: activity.activityType || "",
        situacao: activity.situacao || "Aguardando Análise",
        regimeTramitacao: activity.regimeTramitacao || "Ordinária",
        exercicio: activity.exercicio || "2026",
        approvalType: activity.approvalType || "",
        authorIds: activity.authors ? activity.authors.map(author => author.id) : [],
        file: undefined,
      });
      
      // Don't reset file upload state when editing - preserve any uploaded files
      console.log("Activity loaded in edit mode, preserving file upload state:", {
        uploadedFileURL,
        uploadedFileName,
        formFile: !!formFile
      });
    }
  }, [activity, form]);

  const createMutation = useMutation({
    mutationFn: async (data: any) => {
      const requestData: any = {
        activityNumber: data.activityNumber,
        activityDate: data.activityDate,
        description: data.description,
        activityType: data.activityType,
        situacao: data.situacao,
        regimeTramitacao: data.regimeTramitacao,
        exercicio: data.exercicio,
        approvalType: data.approvalType === "none" ? "" : (data.approvalType || ""),
        authorIds: data.authorIds || [],
      };
      
      // Add eventId only if specified
      if (data.eventId && typeof data.eventId === 'number') {
        requestData.eventId = data.eventId;
      }
      
      // Add Object Storage file info if file was uploaded
      if (uploadedFileURL && uploadedFileURL.trim() !== '') {
        requestData.uploadedFileURL = uploadedFileURL;
        requestData.originalFileName = uploadedFileName || 'document.pdf';
        requestData.fileType = uploadedFileMimeType || formFile?.type || "application/pdf";
      }
      
      const response = await fetch("/api/activities", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(requestData),
        credentials: "include",
      });
      
      if (!response.ok) {
        const error = await response.text();
        throw new Error(error);
      }
      
      return await response.json();
    },
    onSuccess: (data) => {
      toast({
        title: "Atividade criada",
        description: "A atividade legislativa foi criada com sucesso.",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/activities"] });
      setCreatedActivityId(data.id);
      form.reset({
        activityNumber: 0,
        activityDate: new Date().toISOString().split('T')[0],
        description: "",
        eventId: undefined,
        activityType: "",
        situacao: "Aguardando Análise",
        regimeTramitacao: "Ordinária",
        exercicio: "2026",
        approvalType: "",
        authorIds: [],
        file: undefined,
      });
      setFormFile(null);
      setUploadedFileURL("");
      setUploadedFileName("");
    },
    onError: (error: Error) => {
      toast({
        variant: "destructive",
        title: "Erro ao criar atividade",
        description: error.message,
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (data: any) => {
      const requestData: any = {
        activityNumber: data.activityNumber,
        activityDate: data.activityDate,
        description: data.description,
        activityType: data.activityType,
        situacao: data.situacao,
        regimeTramitacao: data.regimeTramitacao,
        exercicio: data.exercicio,
        approvalType: data.approvalType === "none" ? "" : (data.approvalType || ""),
        authorIds: data.authorIds || [],
      };
      
      // Add eventId only if specified
      if (data.eventId && typeof data.eventId === 'number') {
        requestData.eventId = data.eventId;
      }
      
      // Add Object Storage file info ONLY if new file was uploaded
      if (uploadedFileURL && uploadedFileURL.trim() !== '') {
        requestData.uploadedFileURL = uploadedFileURL;
        requestData.originalFileName = uploadedFileName || 'document.pdf';
        requestData.fileType = uploadedFileMimeType || formFile?.type || "application/pdf";
      }
      
      const response = await fetch(`/api/activities/${activityId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(requestData),
        credentials: "include",
        signal: AbortSignal.timeout(120000) // 2 minute timeout
      });
      
      if (!response.ok) {
        const error = await response.text();
        throw new Error(error);
      }
      
      return await response.json();
    },
    onSuccess: (data) => {
      toast({
        title: "Atividade atualizada",
        description: "As informações da atividade foram atualizadas com sucesso.",
      });
      queryClient.setQueryData<LegislativeActivity[]>(
        ["/api/activities"],
        (currentActivities) => replaceActivityInList(currentActivities, data),
      );
      queryClient.setQueryData(
        [`/api/activities/${activityId}`],
        data
      );
      navigate(`/activities/${activityId}`);
      queryClient.invalidateQueries({ queryKey: ["/api/activities"] });
      queryClient.invalidateQueries({ queryKey: [`/api/activities/${activityId}`] });
    },
    onError: (error: Error) => {
      toast({
        variant: "destructive",
        title: "Erro ao atualizar atividade",
        description: getActivityMutationErrorMessage(
          error,
          "Não foi possível atualizar a atividade. Tente novamente.",
        ),
      });
    },
  });

  const onSubmit = (data: FormData) => {
    console.log(`[DEBUG] onSubmit called with data:`, data);
    console.log(`[DEBUG] uploadedFileURL:`, uploadedFileURL);
    console.log(`[DEBUG] uploadedFileName:`, uploadedFileName);
    console.log(`[DEBUG] formFile:`, formFile);
    console.log(`[DEBUG] isEditing:`, isEditing);
    
    if (isEditing) {
      updateMutation.mutate(data);
    } else {
      createMutation.mutate(data);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setFormFile(e.target.files[0]);
    }
  };

  const handleOcrFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setOcrFile(e.target.files[0]);
    }
  };

  const processOcrExtraction = async () => {
    if (!ocrFile) {
      toast({
        variant: "destructive",
        title: "Erro",
        description: "Selecione um arquivo PDF para processar"
      });
      return;
    }

    setOcrProcessing(true);
    
    try {
      const formData = new FormData();
      formData.append('pdf', ocrFile);

      const response = await fetch('/api/activities/ocr-extract', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        throw new Error('Erro ao processar OCR');
      }

      const data = await response.json();
      
      if (data.success && data.parsedData) {
        const parsed = data.parsedData;
        
        // Preencher os campos do formulário com os dados extraídos
        if (parsed.numeroAtividade && parsed.numeroAtividade !== '') {
          form.setValue('activityNumber', parseInt(parsed.numeroAtividade));
        }
        
        if (parsed.dataAtividade && parsed.dataAtividade !== '') {
          form.setValue('activityDate', parsed.dataAtividade);
        }
        
        if (parsed.tipoAtividade && parsed.tipoAtividade !== '') {
          form.setValue('activityType', parsed.tipoAtividade);
        }
        
        if (parsed.exercicio && parsed.exercicio !== '') {
          form.setValue('exercicio', parsed.exercicio);
        }
        
        if (parsed.descricao && parsed.descricao !== '') {
          form.setValue('description', parsed.descricao);
        }

        toast({
          title: "Sucesso!",
          description: `Dados extraídos e formulário preenchido automaticamente. Verifique os campos e faça ajustes se necessário.`,
        });

        // Limpar o arquivo OCR após processamento
        setOcrFile(null);
        
      } else {
        throw new Error('Nenhum dado foi extraído do PDF');
      }

    } catch (error) {
      console.error('OCR Error:', error);
      toast({
        variant: "destructive",
        title: "Erro no processamento OCR",
        description: error instanceof Error ? error.message : "Erro desconhecido ao processar o PDF"
      });
    } finally {
      setOcrProcessing(false);
    }
  };

  const defaultActivityTypes = [
    "Pauta", 
    "Indicação", 
    "Requerimento", 
    "Resolução", 
    "Mensagem", 
    "Moção", 
    "Projeto de Lei",
    "Projeto de Lei Ordinária",
    "Projeto de Lei Complementar",
    "Projeto de Decreto Legislativo",
    "Projeto de Decreto",
    "Projeto de Resolução",
    "Projeto de Emenda",
    "Ata"
  ];

  const defaultSituacaoOptions = [
    "Arquivado",
    "Aguardando Análise",
    "Análise de Parecer",
    "Aguardando Deliberação",
    "Aguardando Despacho do Presidente",
    "Aguardando Envio ao Executivo",
    "Devolvida ao Autor",
    "Pronta para Pauta",
    "Tramitando em Conjunto",
    "Tramitação Finalizada",
    "Vetado"
  ];

  const regimeTramitacaoOptions = [
    "Ordinária",
    "Urgente"
  ];

  const defaultExercicioOptions = [
    "2026",
    "2025",
    "2024",
    "2023",
    "2022",
  ];

  const activityTypes = settingsLoaded
    ? settingList.filter(item => item.module === "activity" && item.settingType === "type").map(item => item.value).sort(comparePortugueseAlphabetically)
    : [...defaultActivityTypes].sort(comparePortugueseAlphabetically);
  const situacaoOptions = settingsLoaded
    ? settingList.filter(item => item.module === "activity" && item.settingType === "status").sort((a, b) => a.sortOrder - b.sortOrder).map(item => item.value)
    : defaultSituacaoOptions;
  const exercicioOptions = settingsLoaded
    ? settingList.filter(item => item.module === "activity" && item.settingType === "exercise").sort((a, b) => a.sortOrder - b.sortOrder).map(item => item.value)
    : defaultExercicioOptions;

  if (activityLoading) {
    return <div className="flex justify-center items-center h-96">Carregando...</div>;
  }

  return (
    <div className="container px-4 sm:px-6 lg:px-8 mx-auto py-8">
      {createdActivityId && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-green-200 bg-green-50 p-4">
          <div>
            <p className="font-medium text-green-900">Atividade cadastrada com sucesso.</p>
            <p className="text-sm text-green-800">Você pode continuar incluindo novas atividades ou consultar o cadastro realizado.</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => navigate(`/activities/${createdActivityId}`)}>
              Ver atividade
            </Button>
            <Button onClick={() => setCreatedActivityId(null)}>
              Cadastrar outra atividade
            </Button>
          </div>
        </div>
      )}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">
          {isEditing ? "Editar Atividade Legislativa" : "Nova Atividade Legislativa"}
        </h1>
        <Button variant="outline" onClick={() => navigate("/activities")}>
          Voltar
        </Button>
      </div>
      
      <Card>
        <CardHeader>
          <CardTitle>{isEditing ? "Editar Atividade Legislativa" : "Cadastro"}</CardTitle>
          <CardDescription>
            {isEditing 
              ? "Altere as informações da atividade legislativa nos campos abaixo." 
              : "Preencha os campos abaixo para criar uma nova atividade legislativa."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              {/* Seção OCR - Extração Automática de PDF */}
              {!isEditing && (
                <>
                  <div className="space-y-2">
                    <h3 className="text-lg font-medium flex items-center">
                      <FileText className="mr-2 h-5 w-5 text-blue-600" />
                      Extração Automática de PDF (OCR)
                    </h3>
                    <p className="text-sm text-gray-600">
                      Faça upload de um PDF para preencher automaticamente os campos do formulário usando OCR
                    </p>
                    <Separator />
                  </div>
                  
                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                    <div className="flex flex-col space-y-4">
                      <div className="flex items-center space-x-4">
                        <div className="flex-1">
                          <Input
                            type="file"
                            accept=".pdf"
                            onChange={handleOcrFileChange}
                            disabled={ocrProcessing}
                            className="bg-white"
                          />
                        </div>
                        <Button
                          type="button"
                          onClick={processOcrExtraction}
                          disabled={!ocrFile || ocrProcessing}
                          className="bg-blue-600 hover:bg-blue-700"
                        >
                          {ocrProcessing ? (
                            <>
                              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                              Processando...
                            </>
                          ) : (
                            <>
                              <FileText className="mr-2 h-4 w-4" />
                              Extrair Dados
                            </>
                          )}
                        </Button>
                      </div>
                      
                      {ocrFile && !ocrProcessing && (
                        <div className="text-sm text-gray-600">
                          <strong>Arquivo selecionado:</strong> {ocrFile.name}
                        </div>
                      )}
                      
                      {ocrProcessing && (
                        <div className="text-sm text-blue-600">
                          Processando PDF com OCR... Isso pode levar alguns segundos.
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )}

              <div className="space-y-2">
                <h3 className="text-lg font-medium">Informações Básicas</h3>
                <Separator />
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <FormField
                  control={form.control}
                  name="activityNumber"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Número da Atividade</FormLabel>
                      <FormControl>
                        <Input type="number" placeholder="0" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                
                <FormField
                  control={form.control}
                  name="activityDate"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Data da Atividade</FormLabel>
                      <FormControl>
                        <Input type="date" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                
                <FormField
                  control={form.control}
                  name="activityType"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Tipo da Atividade</FormLabel>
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
                          {activityTypes.map((type) => (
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
                  name="situacao"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Situação</FormLabel>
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
                          {situacaoOptions.map((situacao) => (
                            <SelectItem key={situacao} value={situacao}>
                              {situacao}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="regimeTramitacao"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Regime de Tramitação</FormLabel>
                      <Select 
                        onValueChange={field.onChange} 
                        defaultValue={field.value}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Selecione o regime" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {regimeTramitacaoOptions.map((regime) => (
                            <SelectItem key={regime} value={regime}>
                              {regime}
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
                  name="exercicio"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Exercício</FormLabel>
                      <Select 
                        onValueChange={field.onChange} 
                        defaultValue={field.value}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Selecione o exercício" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {exercicioOptions.map((exercicio) => (
                            <SelectItem key={exercicio} value={exercicio}>
                              {exercicio}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              
              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Descrição</FormLabel>
                    <FormControl>
                      <Textarea 
                        placeholder="Descrição da atividade legislativa" 
                        className="min-h-[120px]" 
                        {...field} 
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              
              <div className="space-y-2">
                <h3 className="text-lg font-medium">Evento e Aprovação</h3>
                <Separator />
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="eventId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Evento <span className="text-muted-foreground">(opcional)</span></FormLabel>
                      <Select 
                        onValueChange={(value) => field.onChange(value === "none" ? undefined : parseInt(value))} 
                        defaultValue={field.value?.toString() || "none"}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Selecione um evento (opcional)" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="none">Nenhum evento</SelectItem>
                          {events.map((event) => (
                            <SelectItem key={event.id} value={event.id.toString()}>
                              {event.category} #{event.eventNumber} - {formatDate(event.eventDate.toString())}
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
                  name="approvalType"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Tipo de Aprovação <span className="text-muted-foreground">(opcional)</span></FormLabel>
                      <Select 
                        onValueChange={field.onChange} 
                        defaultValue={field.value || "none"}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Selecione o tipo de aprovação" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="none">Não requer aprovação</SelectItem>
                          <SelectItem value="councilors">Aprovação dos Vereadores</SelectItem>
                          <SelectItem value="committees">Aprovação das Comissões</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormDescription>
                        Escolha "Aprovação dos Vereadores" para permitir que todos os vereadores votem, ou "Aprovação das Comissões" para votação restrita aos membros das comissões.
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              
              <div className="space-y-2">
                <h3 className="text-lg font-medium">Autores das Atividades</h3>
                <Separator />
              </div>
              
              <FormField
                control={form.control}
                name="authorIds"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Autores</FormLabel>
                    <FormDescription>
                      Selecione um ou mais vereadores ou representantes do executivo como autores desta atividade
                    </FormDescription>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2 mt-2">
                      {authors.map((author) => (
                        <div key={author.id} className="flex items-center space-x-2">
                          <Checkbox
                            id={`author-${author.id}`}
                            checked={field.value.includes(author.id)}
                            onCheckedChange={(checked) => {
                              if (checked) {
                                field.onChange([...field.value, author.id]);
                              } else {
                                field.onChange(field.value.filter(id => id !== author.id));
                              }
                            }}
                          />
                          <label
                            htmlFor={`author-${author.id}`}
                            className="flex items-center space-x-2 text-sm font-medium leading-none cursor-pointer"
                          >
                            <Avatar className="h-6 w-6">
                              <AvatarImage src={author.profileImageUrl || ""} />
                              <AvatarFallback>{author.name ? author.name.charAt(0) : "U"}</AvatarFallback>
                            </Avatar>
                            <div className="flex flex-col">
                              <span>{author.name}</span>
                              <span className="text-xs text-muted-foreground">
                                {author.role === 'councilor' ? 'Vereador(a)' : 
                                 author.role === 'executive' ? 'Executivo' : 
                                 author.role}
                              </span>
                            </div>
                          </label>
                        </div>
                      ))}
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />
              
              <div className="space-y-2">
                <h3 className="text-lg font-medium">Arquivo</h3>
                <Separator />
              </div>
              
              <div className="grid grid-cols-1 gap-4">
                <div>
                  <FormLabel htmlFor="file">Documento</FormLabel>
                  <div className="mt-2">
                    <SimpleFileUploader
                      onUploadFile={async (file) => {
                        setAttachmentUploading(true);
                        try {
                          const body = new FormData();
                          body.append("file", file);
                          const response = await fetch("/api/activities/upload", {
                            method: "POST",
                            credentials: "include",
                            body,
                          });
                          const data = await response.json().catch(() => ({}));
                          if (!response.ok) {
                            throw new Error(data.message || "Não foi possível enviar o anexo da atividade.");
                          }
                          return { fileUrl: data.filePath, fileName: data.fileName, mimeType: data.mimeType };
                        } finally {
                          setAttachmentUploading(false);
                        }
                      }}
                      onUploadComplete={(uploadedFileURL: string, fileName: string, file?: File, mimeType?: string) => {
                        setUploadedFileURL(uploadedFileURL);
                        setUploadedFileName(fileName);
                        setUploadedFileMimeType(mimeType || file?.type || "");
                        if (file) {
                          setFormFile(file);
                        }
                      }}
                      acceptedTypes=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt"
                      maxFileSize={MAX_LEGISLATIVE_FILE_BYTES}
                      className="w-full"
                    />
                    {uploadedFileURL && (
                      <div className="mt-2 p-3 bg-green-50 border border-green-200 rounded text-sm text-green-800">
                        Arquivo carregado com sucesso.
                      </div>
                    )}
                  </div>
                  {activity && activity.fileName && (
                    <div className="mt-4">
                      <p className="text-sm text-gray-500">Arquivo atual:</p>
                      <div className="flex items-center mt-1">
                        <File className="w-4 h-4 mr-2 text-gray-500" />
                        <a 
                          href={`/api/files/activities/${activity.id}`} 
                          className="text-sm text-primary hover:underline"
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {activity.fileName}
                        </a>
                      </div>
                    </div>
                  )}
                </div>
              </div>
              
              <div className="flex justify-end space-x-4">
                <Button 
                  variant="outline" 
                  type="button" 
                  onClick={() => navigate("/activities")}
                >
                  Cancelar
                </Button>
                <Button 
                  type="submit" 
                  disabled={attachmentUploading || createMutation.isPending || updateMutation.isPending}
                >
                  {createMutation.isPending || updateMutation.isPending ? (
                    <span className="flex items-center gap-1">
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"></span>
                      Salvando...
                    </span>
                  ) : isEditing ? "Atualizar" : "Criar"}
                </Button>
                {!isEditing && (
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={attachmentUploading || createMutation.isPending}
                    onClick={() => form.handleSubmit(onSubmit)()}
                  >
                    Salvar e cadastrar outra
                  </Button>
                )}
              </div>
            </form>
          </Form>
        </CardContent>
      </Card>
      {isEditing && <LinkedDocuments kind="activity" id={Number(activityId)} />}
    </div>
  );
}
