import React, { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Helmet } from "react-helmet";
import { Link, useLocation } from "wouter";
import { Model } from "survey-core";
import { Survey } from "survey-react-ui";
import "survey-core/survey-core.min.css";
import "survey-core/i18n/portuguese-br";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  ChevronRight,
  ClipboardList,
  Eye,
  FileText,
  Globe2,
  GripVertical,
  ListChecks,
  MessageSquareText,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
} from "lucide-react";

type QuestionType =
  | "text"
  | "comment"
  | "email"
  | "radiogroup"
  | "checkbox"
  | "dropdown"
  | "boolean"
  | "number"
  | "date"
  | "rating";

type QuestionDraft = {
  name: string;
  type: QuestionType;
  title: string;
  required: boolean;
  options: string;
};

type SurveyElement = {
  type: string;
  name: string;
  title: string;
  isRequired?: boolean;
  inputType?: string;
  choices?: Array<{ value: string; text: string }>;
};

type CreateSurveyPayload = {
  title: string;
  description: string;
  isActive: boolean;
  surveyJson: {
    title: string;
    description: string | null;
    locale: "pt-br";
    pages: Array<{ name: "page1"; elements: SurveyElement[] }>;
  };
};

const questionTypes: Array<{ value: QuestionType; label: string; description: string }> = [
  { value: "text", label: "Texto curto", description: "Resposta em uma linha" },
  { value: "comment", label: "Texto longo", description: "Resposta aberta em várias linhas" },
  { value: "email", label: "E-mail", description: "Campo com validação de e-mail" },
  { value: "radiogroup", label: "Escolha única", description: "Selecione apenas uma opção" },
  { value: "checkbox", label: "Múltipla escolha", description: "Selecione uma ou mais opções" },
  { value: "dropdown", label: "Lista suspensa", description: "Escolha em uma lista compacta" },
  { value: "boolean", label: "Sim ou não", description: "Resposta direta" },
  { value: "number", label: "Número", description: "Somente valores numéricos" },
  { value: "date", label: "Data", description: "Selecione uma data" },
  { value: "rating", label: "Avaliação", description: "Nota de 1 a 5" },
];

const choiceTypes: QuestionType[] = ["radiogroup", "checkbox", "dropdown"];

function choiceValue(label: string, used: Set<string>) {
  const base =
    label
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "") || "opcao";
  let value = base;
  let suffix = 2;
  while (used.has(value)) {
    value = `${base}_${suffix}`;
    suffix += 1;
  }
  used.add(value);
  return value;
}

function makeElements(questions: QuestionDraft[]): SurveyElement[] {
  return questions.map((question) => {
    const element: SurveyElement = {
      type: question.type === "email" || question.type === "number" || question.type === "date" ? "text" : question.type,
      name: question.name,
      title: question.title.trim(),
    };
    if (question.required) element.isRequired = true;
    if (question.type === "email") element.inputType = "email";
    if (question.type === "number") element.inputType = "number";
    if (question.type === "date") element.inputType = "date";
    if (choiceTypes.includes(question.type)) {
      const used = new Set<string>();
      element.choices = question.options
        .split("\n")
        .map((option) => option.trim())
        .filter(Boolean)
        .map((text) => ({ value: choiceValue(text, used), text }));
    }
    return element;
  });
}

function emptyQuestion(name: string): QuestionDraft {
  return { name, type: "text", title: "", required: false, options: "Opção 1\nOpção 2" };
}

export default function FormularioCreate() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const questionSequence = useRef(1);
  const savingRef = useRef(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [questions, setQuestions] = useState<QuestionDraft[]>([]);
  const [issues, setIssues] = useState<Record<string, string>>({});

  const elements = useMemo(() => makeElements(questions), [questions]);
  const previewModel = useMemo(() => {
    const model = new Model({
      title: title.trim() || "Prévia da pesquisa",
      description: description.trim() || undefined,
      locale: "pt-br",
      pages: [{ name: "page1", elements }],
    });
    model.mode = "display";
    model.showQuestionNumbers = "off";
    model.showNavigationButtons = false;
    return model;
  }, [title, description, elements]);
  useEffect(() => () => previewModel.dispose(), [previewModel]);

  const createSurvey = useMutation({
    mutationFn: async (payload: CreateSurveyPayload) => {
      const response = await fetch("/api/surveys", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      let body: { survey?: { id?: number; title?: string }; message?: string } = {};
      try {
        body = await response.json();
      } catch {
        // A resposta pode estar vazia em falhas inesperadas; a mensagem abaixo continua útil.
      }
      if (!response.ok) {
        throw new Error(body.message || "Não foi possível salvar a pesquisa. Tente novamente.");
      }
      if (!body.survey || typeof body.survey.id !== "number") {
        throw new Error(body.message || "A pesquisa foi enviada, mas não recebemos a confirmação do cadastro.");
      }
      return body.survey;
    },
    onSuccess: (survey) => {
      savingRef.current = false;
      void queryClient.invalidateQueries({ queryKey: ["/api/surveys"] });
      void queryClient.invalidateQueries({ queryKey: ["/api/public/formularios"] });
      toast({
        title: "Pesquisa criada",
        description: "O formulário foi salvo com sucesso.",
      });
      setLocation(`/formularios/${survey.id}`);
    },
    onError: (error: Error) => {
      savingRef.current = false;
      toast({
        variant: "destructive",
        title: "Não foi possível salvar",
        description: error.message || "Verifique sua conexão e tente novamente.",
      });
    },
  });

  const updateQuestion = (name: string, patch: Partial<QuestionDraft>) => {
    setQuestions((current) => current.map((question) => (question.name === name ? { ...question, ...patch } : question)));
    setIssues((current) => {
      const next = { ...current };
      delete next[name];
      delete next[`${name}-options`];
      return next;
    });
  };

  const addQuestion = () => {
    const question = emptyQuestion(`question${questionSequence.current}`);
    questionSequence.current += 1;
    setQuestions((current) => [...current, question]);
    setIssues({});
  };

  const removeQuestion = (name: string) => {
    setQuestions((current) => current.filter((question) => question.name !== name));
    setIssues((current) => {
      const next = { ...current };
      delete next[name];
      delete next[`${name}-options`];
      return next;
    });
  };

  const moveQuestion = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= questions.length) return;
    setQuestions((current) => {
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (savingRef.current) return;
    const nextIssues: Record<string, string> = {};
    if (title.trim().length < 2) nextIssues.title = "Informe um título com pelo menos dois caracteres.";
    if (questions.length === 0) nextIssues.questions = "Adicione pelo menos uma pergunta.";
    if (questions.length > 100) nextIssues.questions = "O formulário pode ter até 100 perguntas.";
    questions.forEach((question) => {
      if (!question.title.trim()) nextIssues[question.name] = "Escreva o enunciado da pergunta.";
      if (choiceTypes.includes(question.type)) {
        const options = question.options.split("\n").map((option) => option.trim()).filter(Boolean);
        if (options.length < 2) nextIssues[`${question.name}-options`] = "Inclua pelo menos duas opções não vazias.";
        if (options.length > 100 || options.some((option) => option.length > 512)) {
          nextIssues[`${question.name}-options`] = "Use até 100 alternativas, com até 512 caracteres cada.";
        }
      }
    });
    setIssues(nextIssues);
    if (Object.keys(nextIssues).length > 0) {
      const firstIssue = Object.keys(nextIssues)[0];
      const targetId = firstIssue === "title" ? "survey-title" : firstIssue === "questions" ? "questions-heading" : firstIssue;
      document.getElementById(targetId)?.focus();
      return;
    }
    const payload: CreateSurveyPayload = {
      title: title.trim(),
      description: description.trim(),
      isActive,
      surveyJson: {
        title: title.trim(),
        description: description.trim() || null,
        locale: "pt-br",
        pages: [{ name: "page1", elements }],
      },
    };
    savingRef.current = true;
    createSurvey.mutate(payload);
  };

  const questionLabel = (type: QuestionType) => questionTypes.find((item) => item.value === type)?.label ?? "Pergunta";

  return (
    <>
      <Helmet>
        <title>Nova pesquisa - Formulários</title>
      </Helmet>

      <main className="min-h-[100dvh] bg-slate-50/70 py-6 sm:py-9">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <Link
            href="/formularios"
            className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-slate-600 transition-colors hover:text-primary"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Voltar para formulários
          </Link>

          <div className="mb-7 flex flex-col gap-5 border-b border-slate-200 pb-6 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-primary">
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10">
                  <ClipboardList className="h-4 w-4" aria-hidden="true" />
                </span>
                Câmara Municipal · Formulários
              </div>
              <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Criar pesquisa pública</h1>
              <p className="mt-2 max-w-xl text-sm leading-6 text-slate-600 sm:text-base">
                Monte perguntas claras para ouvir a população. Você poderá conferir como o formulário ficará antes de publicar.
              </p>
            </div>
            <div className="flex items-center gap-2 self-start sm:self-auto">
              <Badge variant="outline" className="gap-1.5 border-emerald-200 bg-emerald-50 text-emerald-800">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Rascunho novo
              </Badge>
            </div>
          </div>

          <form onSubmit={handleSubmit} noValidate>
            <div className="grid min-w-0 grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(340px,0.82fr)] xl:gap-8">
              <div className="min-w-0 space-y-6">
                <Card className="overflow-hidden border-slate-200/90 shadow-sm">
                  <CardHeader className="border-b border-slate-100 bg-white px-5 py-5 sm:px-7">
                    <div className="flex items-start gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-800">
                        <FileText className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <div>
                        <CardTitle className="text-lg">Sobre a pesquisa</CardTitle>
                        <CardDescription className="mt-1">Um título objetivo ajuda mais pessoas a entenderem o convite.</CardDescription>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-5 px-5 py-6 sm:px-7">
                    <div className="space-y-2">
                      <label htmlFor="survey-title" className="text-sm font-semibold text-slate-800">
                        Título da pesquisa <span className="text-destructive">*</span>
                      </label>
                      <Input
                        id="survey-title"
                        maxLength={160}
                        value={title}
                        onChange={(event) => {
                          setTitle(event.target.value);
                          setIssues((current) => ({ ...current, title: "" }));
                        }}
                        placeholder="Ex.: Como melhorar as praças do município?"
                        aria-invalid={!!issues.title}
                        aria-describedby={issues.title ? "title-error" : "title-hint"}
                        disabled={createSurvey.isPending}
                        className="h-11"
                      />
                      {issues.title ? (
                        <p id="title-error" className="text-sm text-destructive">{issues.title}</p>
                      ) : (
                        <p id="title-hint" className="text-xs text-slate-500">Use uma frase simples, focada em um único tema.</p>
                      )}
                    </div>
                    <div className="space-y-2">
                      <label htmlFor="survey-description" className="text-sm font-semibold text-slate-800">
                        Apresentação <span className="font-normal text-slate-500">(opcional)</span>
                      </label>
                      <Textarea
                        id="survey-description"
                        maxLength={2000}
                        value={description}
                        onChange={(event) => setDescription(event.target.value)}
                        placeholder="Explique por que a Câmara está ouvindo a população e como as respostas serão consideradas."
                        rows={4}
                        disabled={createSurvey.isPending}
                        className="resize-y"
                      />
                      <p className="text-xs text-slate-500">Essa mensagem aparecerá antes das perguntas no portal do cidadão.</p>
                    </div>
                    <div className="rounded-xl border border-primary/15 bg-primary/[0.035] p-4">
                      <div className="flex items-start gap-3">
                        <Checkbox
                          id="survey-active"
                          checked={isActive}
                          onCheckedChange={(checked) => setIsActive(checked === true)}
                          disabled={createSurvey.isPending}
                          className="mt-0.5"
                        />
                        <div className="space-y-1">
                          <label htmlFor="survey-active" className="cursor-pointer text-sm font-semibold text-slate-900">
                            Disponibilizar no portal público ao salvar
                          </label>
                          <p className="text-xs leading-5 text-slate-600">
                            {isActive
                              ? "Marcado: assim que salvar, a pesquisa poderá ser acessada e respondida pelos cidadãos."
                              : "Desmarcado: a pesquisa será salva inativa e não aparecerá para os cidadãos."}
                          </p>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <section aria-labelledby="questions-heading" className="space-y-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                      <div className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">
                        Etapa 2 <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" /> Perguntas
                      </div>
                      <h2 id="questions-heading" className="text-xl font-bold tracking-tight text-slate-900">O que deseja perguntar?</h2>
                      <p className="mt-1 text-sm text-slate-600">Organize as perguntas na ordem em que o cidadão deverá responder.</p>
                    </div>
                    <Button type="button" onClick={addQuestion} disabled={createSurvey.isPending} className="shrink-0">
                      <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
                      Adicionar pergunta
                    </Button>
                  </div>

                  {issues.questions && (
                    <p className="rounded-lg border border-destructive/20 bg-destructive/[0.04] px-4 py-3 text-sm text-destructive" role="alert">
                      {issues.questions}
                    </p>
                  )}

                  {questions.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-10 text-center sm:py-12">
                      <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-600">
                        <ListChecks className="h-6 w-6" aria-hidden="true" />
                      </span>
                      <h3 className="mt-4 font-semibold text-slate-900">Sua pesquisa começa com uma pergunta</h3>
                      <p className="mx-auto mt-1 max-w-sm text-sm leading-6 text-slate-600">
                        Escolha o tipo de resposta que melhor se encaixa no que você quer saber.
                      </p>
                      <Button type="button" variant="outline" onClick={addQuestion} className="mt-5">
                        <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
                        Criar primeira pergunta
                      </Button>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {questions.map((question, index) => {
                        const needsChoices = choiceTypes.includes(question.type);
                        const typeInfo = questionTypes.find((item) => item.value === question.type);
                        return (
                          <Card key={question.name} className="overflow-hidden border-slate-200 shadow-sm">
                            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-4 py-3 sm:px-5">
                              <div className="flex min-w-0 items-center gap-2.5">
                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-slate-500 shadow-sm ring-1 ring-slate-200">
                                  <GripVertical className="h-4 w-4" aria-hidden="true" />
                                </span>
                                <span className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                                  Pergunta {index + 1}
                                </span>
                                <Badge variant="outline" className="hidden border-slate-200 bg-white text-slate-600 sm:inline-flex">
                                  {questionLabel(question.type)}
                                </Badge>
                              </div>
                              <div className="flex items-center gap-1">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => moveQuestion(index, -1)}
                                  disabled={index === 0 || createSurvey.isPending}
                                  aria-label={`Mover pergunta ${index + 1} para cima`}
                                  className="h-8 w-8"
                                >
                                  <ArrowUp className="h-4 w-4" aria-hidden="true" />
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => moveQuestion(index, 1)}
                                  disabled={index === questions.length - 1 || createSurvey.isPending}
                                  aria-label={`Mover pergunta ${index + 1} para baixo`}
                                  className="h-8 w-8"
                                >
                                  <ArrowDown className="h-4 w-4" aria-hidden="true" />
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => removeQuestion(question.name)}
                                  disabled={createSurvey.isPending}
                                  aria-label={`Excluir pergunta ${index + 1}`}
                                  className="h-8 w-8 text-slate-500 hover:text-destructive"
                                >
                                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                                </Button>
                              </div>
                            </div>
                            <CardContent className="space-y-5 p-4 sm:p-5">
                              <div className="space-y-2">
                                <label htmlFor={question.name} className="text-sm font-semibold text-slate-800">
                                  Enunciado <span className="text-destructive">*</span>
                                </label>
                                <Input
                                  id={question.name}
                                  maxLength={1000}
                                  value={question.title}
                                  onChange={(event) => updateQuestion(question.name, { title: event.target.value })}
                                  placeholder="Escreva uma pergunta clara e direta"
                                  aria-invalid={!!issues[question.name]}
                                  disabled={createSurvey.isPending}
                                />
                                {issues[question.name] && <p className="text-sm text-destructive">{issues[question.name]}</p>}
                              </div>
                              <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                                <div className="space-y-2">
                                  <label htmlFor={`${question.name}-type`} className="text-sm font-semibold text-slate-800">Tipo de resposta</label>
                                  <Select
                                    value={question.type}
                                    onValueChange={(value) => updateQuestion(question.name, { type: value as QuestionType })}
                                    disabled={createSurvey.isPending}
                                  >
                                    <SelectTrigger id={`${question.name}-type`} className="bg-white">
                                      <SelectValue placeholder="Selecione um tipo" />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {questionTypes.map((type) => (
                                        <SelectItem key={type.value} value={type.value}>{type.label}</SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                  {typeInfo && <p className="text-xs leading-5 text-slate-500">{typeInfo.description}</p>}
                                </div>
                                <div className="flex items-start gap-3 rounded-lg border border-slate-200 px-3 py-3">
                                  <Checkbox
                                    id={`${question.name}-required`}
                                    checked={question.required}
                                    onCheckedChange={(checked) => updateQuestion(question.name, { required: checked === true })}
                                    disabled={createSurvey.isPending}
                                    className="mt-0.5"
                                  />
                                  <div className="space-y-0.5">
                                    <label htmlFor={`${question.name}-required`} className="cursor-pointer text-sm font-medium text-slate-800">
                                      Resposta obrigatória
                                    </label>
                                    <p className="text-xs leading-5 text-slate-500">O cidadão precisará responder para continuar.</p>
                                  </div>
                                </div>
                              </div>
                              {needsChoices && (
                                <div className="space-y-2">
                                  <label htmlFor={`${question.name}-options`} className="text-sm font-semibold text-slate-800">
                                    Opções de resposta <span className="text-destructive">*</span>
                                  </label>
                                  <Textarea
                                    id={`${question.name}-options`}
                                    value={question.options}
                                    onChange={(event) => updateQuestion(question.name, { options: event.target.value })}
                                    placeholder={"Uma opção por linha\nEx.: No centro\nEx.: Nos bairros"}
                                    rows={4}
                                    aria-invalid={!!issues[`${question.name}-options`]}
                                    disabled={createSurvey.isPending}
                                  />
                                  {issues[`${question.name}-options`] ? (
                                    <p className="text-sm text-destructive">{issues[`${question.name}-options`]}</p>
                                  ) : (
                                    <p className="text-xs text-slate-500">Digite uma opção por linha. São necessárias pelo menos duas.</p>
                                  )}
                                </div>
                              )}
                            </CardContent>
                          </Card>
                        );
                      })}
                    </div>
                  )}
                </section>

                <div className="flex flex-col-reverse gap-3 border-t border-slate-200 pt-5 sm:flex-row sm:items-center sm:justify-between">
                  <Link
                    href="/formularios"
                    className="inline-flex min-h-10 items-center justify-center rounded-md px-4 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
                  >
                    Cancelar e voltar
                  </Link>
                  <Button type="submit" disabled={createSurvey.isPending} className="min-h-11 min-w-44">
                    {createSurvey.isPending ? (
                      <>
                        <span className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden="true" />
                        Salvando pesquisa…
                      </>
                    ) : (
                      <>
                        <Save className="mr-2 h-4 w-4" aria-hidden="true" />
                        Salvar pesquisa
                      </>
                    )}
                  </Button>
                </div>
                {createSurvey.isError && (
                  <div role="alert" className="rounded-xl border border-destructive/25 bg-destructive/[0.04] px-4 py-3 text-sm text-destructive">
                    <p className="font-semibold">Não foi possível concluir o cadastro.</p>
                    <p className="mt-1">{createSurvey.error.message} Seus dados continuam preenchidos; revise e tente novamente.</p>
                  </div>
                )}
              </div>

              <aside className="min-w-0 lg:sticky lg:top-6">
                <Card className="overflow-hidden border-slate-200 shadow-sm">
                  <CardHeader className="border-b border-slate-100 bg-white px-5 py-4">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.15em] text-primary">
                          <Eye className="h-4 w-4" aria-hidden="true" />
                          Prévia
                        </div>
                        <CardTitle className="mt-1 text-base">Visão do cidadão</CardTitle>
                      </div>
                      <Badge variant="outline" className="gap-1.5 border-slate-200 bg-slate-50 text-slate-600">
                        <Globe2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Portal público
                      </Badge>
                    </div>
                    <CardDescription className="pt-1">
                      Atualizada enquanto você edita. Nada será enviado até salvar.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="p-0">
                    <div className="border-b border-slate-100 bg-[#f5f7fa] px-5 py-3">
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
                        {isActive ? "Pesquisa disponível após salvar" : "Pesquisa ficará indisponível"}
                      </div>
                    </div>
                    <div className="min-h-72 bg-white px-4 py-5 sm:px-6">
                      {questions.length === 0 ? (
                        <div className="flex min-h-60 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-5 text-center">
                          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-slate-500 shadow-sm">
                            <MessageSquareText className="h-5 w-5" aria-hidden="true" />
                          </span>
                          <p className="mt-3 text-sm font-semibold text-slate-800">A prévia aparecerá aqui</p>
                          <p className="mt-1 max-w-xs text-xs leading-5 text-slate-500">
                            Adicione perguntas para ver o formulário como será apresentado no portal.
                          </p>
                        </div>
                      ) : (
                        <div className="survey-preview">
                          <Survey model={previewModel} />
                        </div>
                      )}
                    </div>
                    <div className="border-t border-slate-100 bg-slate-50/70 px-5 py-4">
                      <div className="flex items-start gap-2.5">
                        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                        <p className="text-xs leading-5 text-slate-600">
                          A prévia é apenas para conferência. As respostas aqui não são registradas.
                        </p>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <div className="mt-4 rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                    <Check className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                    Antes de publicar
                  </div>
                  <ul className="mt-2 space-y-1.5 pl-6 text-xs leading-5 text-slate-600">
                    <li>Use uma pergunta por assunto.</li>
                    <li>Prefira palavras simples e opções sem sobreposição.</li>
                    <li>Marque obrigatória apenas quando necessário.</li>
                  </ul>
                </div>
              </aside>
            </div>
          </form>
        </div>
      </main>
      <style>{`
        .survey-preview .sd-root-modern,
        .survey-preview .sd-root {
          --sjs-general-backcolor: transparent;
          --sjs-general-backcolor-dark: #f8fafc;
          --sjs-general-forecolor: #1e293b;
          --sjs-primary-backcolor: hsl(var(--primary));
          --sjs-primary-backcolor-light: hsl(var(--primary) / 0.12);
          --sjs-corner-radius: 0.625rem;
          font-family: inherit;
        }
        .survey-preview .sd-body {
          padding: 0;
        }
        .survey-preview .sd-title {
          padding: 0 0 1rem;
          font-size: 1.125rem;
          line-height: 1.5;
          font-weight: 700;
          color: #0f172a;
        }
        .survey-preview .sd-description {
          padding: 0 0 1.25rem;
          color: #64748b;
          font-size: 0.875rem;
          line-height: 1.5;
        }
        .survey-preview .sd-question {
          padding: 1rem 0;
        }
      `}</style>
    </>
  );
}