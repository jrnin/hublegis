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
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { User, Legislature } from "@shared/schema";
import { Loader2 } from "lucide-react";
import { adminUserCreateSchema as createFormSchema, adminUserUpdateSchema as updateFormSchema } from "@shared/adminUserValidation";
import { allAccessModules, profileLabels } from "@shared/moduleAccess";
import type { AccessModule } from "@shared/moduleAccess";
import { useModuleAccess, useModuleAccessSettings } from "@/hooks/useModuleAccess";
import { Link } from "wouter";

// Componente para label com asterisco vermelho indicando campo obrigatório
const RequiredLabel = ({ children }: { children: React.ReactNode }) => (
  <span>
    {children} <span className="text-red-500">*</span>
  </span>
);

// Função de formatação de data
function formatDate(date: Date | string | null | undefined): string {
  if (!date) return '';
  
  const dateObj = typeof date === 'string' ? new Date(date) : date;
  return dateObj instanceof Date ? dateObj.toISOString().split('T')[0] : '';
}

type FormData = z.infer<typeof createFormSchema> & z.infer<typeof updateFormSchema>;

export default function UserForm() {
  const [_, navigate] = useLocation();
  const params = useParams();
  const userId = params.id;
  const isEditing = !!userId;
  const { toast } = useToast();
  const mine = useModuleAccess();
  const isConfirmedAdmin = mine.isSuccess && !mine.isError && mine.data.role === "admin";
  const canReadLegislatures = mine.isSuccess && !mine.isError &&
    (mine.data.role === "admin" || mine.data.modules.includes("legislatures"));
  const adminSettings = useModuleAccessSettings({ enabled: isConfirmedAdmin });
  const [isLoadingAddress, setIsLoadingAddress] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);

  const { data: user, isLoading: userLoading } = useQuery<User>({
    queryKey: [`/api/users/${userId}`],
    enabled: !!userId,
  });

  const { data: legislatures = [] } = useQuery<Legislature[]>({
    queryKey: ["/api/legislatures"],
    enabled: canReadLegislatures,
  });

  const form = useForm<FormData>({
    resolver: zodResolver(isEditing ? updateFormSchema : createFormSchema),
    defaultValues: {
      name: "",
      email: "",
      cpf: "",
      birthDate: "",
      zipCode: "",
      address: "",
      neighborhood: "",
      number: "",
      city: "",
      state: "",
      role: "councilor",
      legislatureId: undefined,
      maritalStatus: "",
      occupation: "",
      education: "",
      partido: "",
      password: "",
      confirmPassword: "",
    }
  });

  useEffect(() => {
    if (user) {
      form.reset({
        name: user.name || "",
        email: user.email || "",
        cpf: user.cpf || "",
        birthDate: user.birthDate ? new Date(user.birthDate).toISOString().split('T')[0] : "",
        zipCode: user.zipCode || "",
        address: user.address || "",
        neighborhood: user.neighborhood || "",
        number: user.number || "",
        city: user.city || "",
        state: user.state || "",
        role: user.role as "admin" | "restricted" | "councilor" | "executive",
        legislatureId: user.legislatureId ? Number(user.legislatureId) : undefined,
        maritalStatus: user.maritalStatus || "",
        occupation: user.occupation || "",
        education: user.education || "",
        partido: user.partido || "",
      });
    }
  }, [user, form]);

  const createMutation = useMutation({
    mutationFn: async (data: FormData) => {
      await apiRequest("POST", "/api/users", data);
    },
    onSuccess: () => {
      toast({
        title: "Usuário criado",
        description: "O usuário foi criado com sucesso.",
      });
      navigate("/users");
      queryClient.invalidateQueries({ queryKey: ["/api/users"] });
    },
    onError: (error: Error) => {
      toast({
        variant: "destructive",
        title: "Erro ao criar usuário",
        description: error.message,
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (data: FormData) => {
      await apiRequest("PUT", `/api/users/${userId}`, data);
    },
    onSuccess: () => {
      toast({
        title: "Usuário atualizado",
        description: "As informações do usuário foram atualizadas com sucesso.",
      });
      navigate("/users");
      queryClient.invalidateQueries({ queryKey: ["/api/users"] });
      queryClient.invalidateQueries({ queryKey: [`/api/users/${userId}`] });
    },
    onError: (error: Error) => {
      toast({
        variant: "destructive",
        title: "Erro ao atualizar usuário",
        description: error.message,
      });
    },
  });

  const onSubmit = (data: FormData) => {
    // Preparar os dados para envio, garantindo tipos corretos
    const submitData = { 
      ...data,
      // Garantir que legislatureId seja um número ou undefined
      legislatureId: data.legislatureId ? Number(data.legislatureId) : null
    };
    
    if (isEditing) {
      // Se a senha está vazia, não a inclua no payload de envio
      if (!submitData.password || submitData.password === '') {
        const dataToSubmit = { ...submitData };
        // Usando cópia separada para evitar problemas com tipagem
        const { password, confirmPassword, ...restData } = dataToSubmit;
        updateMutation.mutate(restData as FormData);
      } else {
        updateMutation.mutate(submitData);
      }
    } else {
      createMutation.mutate(submitData);
    }
  };

  const lookupAddress = async (zipCode: string) => {
    if (!zipCode || zipCode.length !== 9) return;
    
    setIsLoadingAddress(true);
    try {
      const cleanZip = zipCode.replace('-', '');
      const response = await fetch(`https://viacep.com.br/ws/${cleanZip}/json/`);
      const data = await response.json();
      
      if (!data.erro) {
        form.setValue('address', data.logradouro);
        form.setValue('neighborhood', data.bairro);
        form.setValue('city', data.localidade);
        form.setValue('state', data.uf);
      }
    } catch (error) {
      console.error('Erro ao buscar CEP:', error);
    } finally {
      setIsLoadingAddress(false);
    }
  };

  const handleCepChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    form.setValue('zipCode', value);
    
    if (value.length === 9) {
      lookupAddress(value);
    }
  };

  const handleCpfChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let value = e.target.value.replace(/\D/g, '');
    
    if (value.length <= 11) {
      // Format as 000.000.000-00
      value = value.replace(/(\d{3})(\d)/, '$1.$2')
        .replace(/(\d{3})(\d)/, '$1.$2')
        .replace(/(\d{3})(\d{1,2})$/, '$1-$2');
    }
    
    form.setValue('cpf', value);
  };

  const handleZipCodeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let value = e.target.value.replace(/\D/g, '');
    
    if (value.length <= 8) {
      // Format as 00000-000
      value = value.replace(/^(\d{5})(\d)/, '$1-$2');
    }
    
    form.setValue('zipCode', value);
    
    if (value.length === 9) {
      lookupAddress(value);
    }
  };
  
  // Upload autenticado pelo servidor, sem credenciais ou URLs externas no navegador.
  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0 || !userId) {
      return;
    }
    
    const file = e.target.files[0];
    // Validar o tamanho do arquivo (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      toast({
        variant: "destructive",
        title: "Erro ao enviar imagem",
        description: "A imagem deve ter no máximo 5MB.",
      });
      return;
    }
    
    // Validar tipo de arquivo
    const allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      toast({
        variant: "destructive",
        title: "Formato não suportado",
        description: "Por favor, use arquivos JPG, PNG, GIF ou WebP.",
      });
      return;
    }
    
    setIsUploadingAvatar(true);
    
    try {
      const body = new FormData();
      body.append("file", file);
      const updateResponse = await fetch(`/api/users/${userId}/avatar`, {
        method: 'POST',
        body,
      });
      
      if (!updateResponse.ok) {
        const error = await updateResponse.json();
        throw new Error(error.message || 'Erro ao atualizar avatar do usuário');
      }
      
      const data = await updateResponse.json();
      
      // Atualizar o cache do usuário com a nova URL de imagem
      queryClient.setQueryData([`/api/users/${userId}`], (oldData: any) => {
        return {
          ...oldData,
          profileImageUrl: data.profileImageUrl
        };
      });
      queryClient.invalidateQueries({ queryKey: ["/api/users"] });
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      
      toast({
        title: "Imagem atualizada",
        description: "Sua foto de perfil foi atualizada com sucesso.",
      });
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Erro ao enviar imagem",
        description: error.message || "Ocorreu um erro ao enviar a imagem. Tente novamente.",
      });
    } finally {
      setIsUploadingAvatar(false);
      e.target.value = "";
    }
  };

  const selectedRole = form.watch("role") as string;
  const selectedModules: AccessModule[] = selectedRole === "admin"
    ? allAccessModules.map((item) => item.id)
    : isConfirmedAdmin
      ? adminSettings.data?.permissions[selectedRole as "restricted" | "councilor" | "executive"] || []
      : selectedRole === mine.data?.role ? mine.data.modules : [];

  if (userLoading) {
    return <div className="flex justify-center items-center h-96">Carregando...</div>;
  }

  return (
    <div className="container px-4 sm:px-6 lg:px-8 mx-auto py-8">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">
          {isEditing ? "Editar Usuário" : "Novo Usuário"}
        </h1>
        <Button variant="outline" onClick={() => navigate("/users")}>
          Voltar
        </Button>
      </div>
      
      <Card>
        <CardHeader>
          <CardTitle>{isEditing ? "Editar Usuário" : "Novo Usuário"}</CardTitle>
          <CardDescription>
            {isEditing 
              ? "Altere as informações do usuário nos campos abaixo." 
              : "Preencha os campos abaixo para criar um novo usuário."} 
            <br />
            <span className="text-red-500 font-medium">*</span> indica campos obrigatórios.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              <div className="flex items-center gap-4 mb-6">
                <div className="relative group">
                  <Avatar className="h-20 w-20 border-2 border-gray-200">
                    <AvatarImage 
                      src={user?.profileImageUrl || ""} 
                      alt={user?.name || "Foto do usuário"} 
                    />
                    <AvatarFallback>
                      {user?.name ? user.name.charAt(0).toUpperCase() : "U"}
                    </AvatarFallback>
                  </Avatar>
                  
                  {isEditing && isUploadingAvatar && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black bg-opacity-70 text-white rounded-full">
                      <Loader2 className="h-6 w-6 animate-spin" />
                    </div>
                  )}
                  
                  {isEditing && !isUploadingAvatar && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black bg-opacity-50 text-white opacity-0 group-hover:opacity-100 rounded-full transition-opacity cursor-pointer">
                      <label htmlFor="avatar-upload" className="cursor-pointer text-xs font-medium">
                        Alterar foto
                      </label>
                      <input 
                        id="avatar-upload" 
                        type="file" 
                        className="hidden" 
                        accept="image/jpeg,image/png,image/gif,image/webp"
                        onChange={handleAvatarUpload}
                      />
                    </div>
                  )}
                </div>
                <div>
                  <h2 className="text-lg font-medium">{user?.name || "Novo Usuário"}</h2>
                  <p className="text-sm text-muted-foreground">{user?.email || "Adicione um email"}</p>
                  {isEditing && (
                    <p className="text-xs text-muted-foreground mt-1">
                      Passe o mouse sobre a imagem para alterar a foto
                    </p>
                  )}
                </div>
              </div>
              
              <div className="space-y-2">
                <h3 className="text-lg font-medium">Informações Pessoais</h3>
                <Separator />
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel><RequiredLabel>Nome Completo</RequiredLabel></FormLabel>
                      <FormControl>
                        <Input placeholder="Nome completo" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                
                <FormField
                  control={form.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Email</FormLabel>
                      <FormControl>
                        <Input placeholder="email@exemplo.com" {...field} />
                      </FormControl>
                      <FormDescription>
                        Opcional. O usuário só poderá entrar no sistema após informar um e-mail válido.
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                
                <FormField
                  control={form.control}
                  name="cpf"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>CPF</FormLabel>
                      <FormControl>
                        <Input 
                          placeholder="000.000.000-00" 
                          value={field.value} 
                          onChange={handleCpfChange}
                          maxLength={14}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                
                <FormField
                  control={form.control}
                  name="birthDate"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Data de Nascimento</FormLabel>
                      <FormControl>
                        <Input type="date" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                
                <FormField
                  control={form.control}
                  name="maritalStatus"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Estado Civil</FormLabel>
                      <Select 
                        onValueChange={field.onChange} 
                        defaultValue={field.value}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Selecione" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="solteiro">Solteiro(a)</SelectItem>
                          <SelectItem value="casado">Casado(a)</SelectItem>
                          <SelectItem value="divorciado">Divorciado(a)</SelectItem>
                          <SelectItem value="viuvo">Viúvo(a)</SelectItem>
                          <SelectItem value="uniaoEstavel">União Estável</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                
                <FormField
                  control={form.control}
                  name="occupation"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Ocupação</FormLabel>
                      <FormControl>
                        <Input placeholder="Ocupação" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                
                <FormField
                  control={form.control}
                  name="education"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Escolaridade</FormLabel>
                      <Select 
                        onValueChange={field.onChange} 
                        defaultValue={field.value}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Selecione" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="fundamental">Ensino Fundamental</SelectItem>
                          <SelectItem value="medio">Ensino Médio</SelectItem>
                          <SelectItem value="superior">Ensino Superior</SelectItem>
                          <SelectItem value="posGraduacao">Pós-Graduação</SelectItem>
                          <SelectItem value="mestrado">Mestrado</SelectItem>
                          <SelectItem value="doutorado">Doutorado</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                
                <FormField
                  control={form.control}
                  name="partido"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Partido (Opcional)</FormLabel>
                      <FormControl>
                        <Input placeholder="Ex: PT, PSDB, MDB..." {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              
              <div className="space-y-2">
                <h3 className="text-lg font-medium">Endereço</h3>
                <Separator />
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <FormField
                  control={form.control}
                  name="zipCode"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>CEP</FormLabel>
                      <FormControl>
                        <Input 
                          placeholder="00000-000" 
                          value={field.value} 
                          onChange={handleZipCodeChange}
                          maxLength={9}
                        />
                      </FormControl>
                      {isLoadingAddress && <p className="text-xs text-muted-foreground">Buscando endereço...</p>}
                      <FormMessage />
                    </FormItem>
                  )}
                />
                
                <FormField
                  control={form.control}
                  name="address"
                  render={({ field }) => (
                    <FormItem className="col-span-2">
                      <FormLabel>Endereço</FormLabel>
                      <FormControl>
                        <Input placeholder="Rua/Avenida" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                
                <FormField
                  control={form.control}
                  name="number"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Número</FormLabel>
                      <FormControl>
                        <Input placeholder="Número" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                
                <FormField
                  control={form.control}
                  name="neighborhood"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Bairro</FormLabel>
                      <FormControl>
                        <Input placeholder="Bairro" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                
                <FormField
                  control={form.control}
                  name="city"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Cidade</FormLabel>
                      <FormControl>
                        <Input placeholder="Cidade" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                
                <FormField
                  control={form.control}
                  name="state"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Estado</FormLabel>
                      <FormControl>
                        <Input placeholder="UF" maxLength={2} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              
              <div className="space-y-2">
                <h3 className="text-lg font-medium">Informações do Sistema</h3>
                <Separator />
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="role"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel><RequiredLabel>Perfil</RequiredLabel></FormLabel>
                      <Select 
                        onValueChange={value => { if (value) field.onChange(value); }}
                        value={field.value}
                        disabled={!isConfirmedAdmin}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Selecione um perfil" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="admin">Administrador</SelectItem>
                          <SelectItem value="councilor">Vereador</SelectItem>
                          <SelectItem value="restricted">Restrito</SelectItem>
                          <SelectItem value="executive">Prefeitura</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <div className="rounded-md border bg-muted/20 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div><p className="text-sm font-semibold">Módulos de {profileLabels[selectedRole as keyof typeof profileLabels] || "perfil"}</p><p className="mt-1 text-xs text-muted-foreground">A configuração é aplicada a todos os usuários com este perfil.</p></div>
                    {isConfirmedAdmin && <Link className="text-xs font-semibold text-primary hover:underline" href="/settings/profiles">Configurar perfis</Link>}
                  </div>
                  {selectedRole === "admin" ? <p className="mt-3 text-sm">Administrador — acesso total aos módulos.</p>
                    : selectedModules.length ? <div className="mt-3 flex flex-wrap gap-1.5">{selectedModules.map((id) => <span key={id} className="rounded-full border bg-background px-2.5 py-1 text-xs">{allAccessModules.find((m) => m.id === id)?.label}</span>)}</div>
                    : <p className="mt-3 text-sm text-muted-foreground">{adminSettings.isLoading && isConfirmedAdmin ? "Carregando configuração…" : "Nenhum módulo habilitado ou configuração não disponível para este perfil."}</p>}
                </div>
                
                {form.watch("role") === "councilor" && canReadLegislatures && (
                  <FormField
                    control={form.control}
                    name="legislatureId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Legislatura</FormLabel>
                        <Select 
                          onValueChange={(value) => field.onChange(value ? Number(value) : undefined)} 
                          value={field.value ? String(field.value) : undefined}
                        >
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Selecione uma legislatura" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {legislatures.map((legislature) => (
                              <SelectItem key={legislature.id} value={String(legislature.id)}>
                                {legislature.number}ª Legislatura ({formatDate(legislature.startDate)} - {formatDate(legislature.endDate)})
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                )}
                {form.watch("role") === "councilor" && !canReadLegislatures && isEditing && user?.legislatureId && (
                  <p className="text-sm text-muted-foreground md:col-span-2">
                    Vínculo de legislatura existente (ID {user.legislatureId}) preservado. A lista só é consultada quando o perfil tem acesso ao módulo.
                  </p>
                )}
                
                <div className="space-y-2">
                  <h3 className="text-lg font-medium">{isEditing ? "Alterar Senha" : "Senha"}</h3>
                  <Separator />
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="password"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>
                          {isEditing ? (
                            "Nova Senha (Opcional)"
                          ) : (
                            <RequiredLabel>Senha</RequiredLabel>
                          )}
                        </FormLabel>
                        <FormControl>
                          <Input 
                            type="password" 
                            placeholder={isEditing ? "Nova senha (deixe em branco para manter a atual)" : "Senha"} 
                            {...field} 
                          />
                        </FormControl>
                        <FormMessage />
                        {isEditing && (
                          <FormDescription>
                            Deixe em branco para manter a senha atual
                          </FormDescription>
                        )}
                      </FormItem>
                    )}
                  />
                  
                  <FormField
                    control={form.control}
                    name="confirmPassword"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>
                          {isEditing ? (
                            "Confirmar Nova Senha (Opcional)"
                          ) : (
                            "Confirmar Senha (Opcional)"
                          )}
                        </FormLabel>
                        <FormControl>
                          <Input 
                            type="password" 
                            placeholder="Confirme a senha" 
                            {...field} 
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </div>
              
              <div className="flex justify-end space-x-4">
                <Button 
                  variant="outline" 
                  type="button" 
                  onClick={() => navigate("/users")}
                >
                  Cancelar
                </Button>
                <Button 
                  type="submit" 
                  disabled={createMutation.isPending || updateMutation.isPending}
                >
                  {createMutation.isPending || updateMutation.isPending ? (
                    <span className="flex items-center gap-1">
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"></span>
                      Salvando...
                    </span>
                  ) : isEditing ? "Atualizar" : "Criar"}
                </Button>
              </div>
            </form>
          </Form>
        </CardContent>
      </Card>
    </div>
  );
}
