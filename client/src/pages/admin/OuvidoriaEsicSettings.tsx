import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { AlertTriangle, Check, Clock3, Plus, RefreshCw, Shield, ShieldCheck } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Link } from "wouter";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

const API = "/api/admin/ouvidoria-esic";

type Domain = "OUVIDORIA" | "ESIC";
type Lookup = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  active: boolean;
  sortOrder: number;
};
type ManifestationType = {
  id: string;
  domain: Domain;
  code: string;
  label: string;
  allowsAnonymous: boolean;
  requiresIdentity: boolean;
  active: boolean;
  sortOrder: number;
};
type PersonOption = { id: string; name: string; email: string; role: string };
type UnitSubject = { id: string; unitId: string; subjectId: string; active: boolean };
type SubjectCategory = { id: string; subjectId: string; categoryId: string; active: boolean };
type UnitUser = { id: string; unitId: string; userId: string; active: boolean };
type ModuleRole = {
  id: string;
  userId: string;
  userName: string | null;
  userEmail: string | null;
  roleName: string;
  unitId: string | null;
  unitName: string | null;
  active: boolean;
  createdAt: string;
};
type DeadlineRule = {
  id: string;
  domain: Domain;
  manifestationTypeId: string | null;
  version: number;
  initialDays: number;
  extensionDays: number;
  extensionRequiresReason: boolean;
  effectiveFrom: string;
  justification: string;
};
type Protocol = { domain: Domain; prefix: string; randomCodeLength: number; alphabet: string; privacyPolicyUrl?: string | null };
type WorkflowState = { id: string; domain: Domain; code: string; label: string; initial: boolean; terminal: boolean };
type WorkflowTransition = { id: string; domain: Domain; fromState: string; toState: string; action: string; adminOnly: boolean };
type AuditEvent = {
  id: string;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  requestId: string | null;
  createdAt: string;
  beforeState: unknown;
  afterState: unknown;
};
type AdminConfig = {
  types: ManifestationType[];
  units: Lookup[];
  subjects: Lookup[];
  categories: Lookup[];
  subjectCategories: SubjectCategory[];
  unitSubjects: UnitSubject[];
  unitUsers: UnitUser[];
  roles: ModuleRole[];
  availableUsers: PersonOption[];
  deadlineRules: DeadlineRule[];
  protocols: Protocol[];
  states: WorkflowState[];
  transitions: WorkflowTransition[];
  permissions: { canManage: boolean; canViewAudit: boolean };
};
type AccessInfo = { canManage: boolean; canViewAudit: boolean; canViewCases: boolean };
type SaveOperation = { method: string; url: string; data?: unknown };

const roleOptions = [
  "OUVIDORIA_ADMIN",
  "OUVIDORIA_GESTOR",
  "OUVIDORIA_ATENDENTE",
  "SIC_GESTOR",
  "SIC_ATENDENTE",
  "UNIT_RESPONSIBLE",
  "AUDITOR",
];

function FieldLabel({ children }: { children: string }) {
  return <span className="mb-1 block text-sm font-medium text-slate-700">{children}</span>;
}

function LookupEditor({
  title,
  description,
  endpoint,
  records,
  noun,
  save,
}: {
  title: string;
  description: string;
  endpoint: string;
  records: Lookup[];
  noun: string;
  save: (operation: SaveOperation) => void;
}) {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [notes, setNotes] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!code.trim() || !name.trim()) return;
    save({
      method: "POST",
      url: `${API}/${endpoint}`,
      data: { code: code.trim().toUpperCase().replace(/\s+/g, "_"), name: name.trim(), description: notes.trim() || null, sortOrder: records.length + 1 },
    });
    setCode("");
    setName("");
    setNotes("");
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <form className="grid gap-3 rounded-lg border bg-slate-50 p-4 md:grid-cols-2" onSubmit={submit}>
          <label>
            <FieldLabel>Código</FieldLabel>
            <Input value={code} onChange={(event) => setCode(event.target.value)} placeholder="Ex.: ATENDIMENTO" maxLength={60} required />
          </label>
          <label>
            <FieldLabel>Nome</FieldLabel>
            <Input value={name} onChange={(event) => setName(event.target.value)} placeholder={`Nome do ${noun}`} maxLength={160} required />
          </label>
          <label className="md:col-span-2">
            <FieldLabel>Descrição (opcional)</FieldLabel>
            <Input value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={2000} />
          </label>
          <div className="md:col-span-2">
            <Button type="submit" disabled={!code.trim() || !name.trim()}>
              <Plus className="mr-2 h-4 w-4" /> Adicionar {noun}
            </Button>
          </div>
        </form>
        <div className="divide-y rounded-lg border">
          {records.length === 0 ? <p className="p-4 text-sm text-muted-foreground">Nenhum cadastro.</p> : records.map((item) => (
            <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
              <div>
                <p className="font-medium">{item.name}</p>
                <p className="text-xs text-muted-foreground">{item.code}{item.description ? ` · ${item.description}` : ""}</p>
              </div>
              <Button
                type="button"
                size="sm"
                variant={item.active ? "outline" : "secondary"}
                onClick={() => save({ method: "PATCH", url: `${API}/${endpoint}/${item.id}`, data: { active: !item.active } })}
                aria-label={`${item.active ? "Inativar" : "Ativar"} ${item.name}`}
              >
                {item.active ? "Ativo · inativar" : "Inativo · ativar"}
              </Button>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function TypesPanel({ types, save }: { types: ManifestationType[]; save: (operation: SaveOperation) => void }) {
  const [domain, setDomain] = useState<Domain>("OUVIDORIA");
  const [code, setCode] = useState("");
  const [label, setLabel] = useState("");
  const [allowsAnonymous, setAllowsAnonymous] = useState(false);
  const [requiresIdentity, setRequiresIdentity] = useState(true);
  const current = useMemo(() => types.filter((type) => type.domain === domain), [types, domain]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    save({
      method: "POST",
      url: `${API}/types`,
      data: {
        domain,
        code: code.trim().toUpperCase().replace(/\s+/g, "_"),
        label: label.trim(),
        allowsAnonymous,
        requiresIdentity,
        sortOrder: current.length + 1,
      },
    });
    setCode("");
    setLabel("");
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Tipos de manifestação</CardTitle>
        <CardDescription>Tipos configuráveis por domínio. Os registros são inativados, nunca apagados.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="max-w-xs">
          <FieldLabel>Domínio</FieldLabel>
          <Select value={domain} onValueChange={(value) => setDomain(value as Domain)}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="OUVIDORIA">Ouvidoria</SelectItem>
              <SelectItem value="ESIC">e-SIC</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <form onSubmit={submit} className="grid gap-3 rounded-lg border bg-slate-50 p-4 md:grid-cols-2">
          <label>
            <FieldLabel>Código</FieldLabel>
            <Input value={code} onChange={(event) => setCode(event.target.value)} placeholder="Ex.: DENUNCIA" maxLength={60} required />
          </label>
          <label>
            <FieldLabel>Nome exibido</FieldLabel>
            <Input value={label} onChange={(event) => setLabel(event.target.value)} maxLength={120} required />
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" checked={allowsAnonymous} onChange={(event) => setAllowsAnonymous(event.target.checked)} className="mt-1" />
            Permitir opção de denúncia não identificada
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" checked={requiresIdentity} onChange={(event) => setRequiresIdentity(event.target.checked)} className="mt-1" />
            Exigir identificação para a modalidade identificada
          </label>
          <div className="md:col-span-2"><Button type="submit" disabled={!code.trim() || !label.trim()}><Plus className="mr-2 h-4 w-4" /> Adicionar tipo</Button></div>
        </form>
        <div className="divide-y rounded-lg border">
          {current.map((type) => (
            <div key={type.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
              <div>
                <p className="font-medium">{type.label}</p>
                <p className="text-xs text-muted-foreground">{type.code} · {type.domain}{type.allowsAnonymous ? " · permite denúncia não identificada" : ""}</p>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={type.active ? "default" : "secondary"}>{type.active ? "Ativo" : "Inativo"}</Badge>
                <Button size="sm" variant="outline" onClick={() => save({ method: "PATCH", url: `${API}/types/${type.id}`, data: { active: !type.active } })}>
                  {type.active ? "Inativar" : "Ativar"}
                </Button>
              </div>
            </div>
          ))}
          {current.length === 0 && <p className="p-4 text-sm text-muted-foreground">Nenhum tipo neste domínio.</p>}
        </div>
      </CardContent>
    </Card>
  );
}

function RelationshipPanel({ config, save }: { config: AdminConfig; save: (operation: SaveOperation) => void }) {
  const activeUnits = config.units.filter((unit) => unit.active);
  const activeSubjects = config.subjects.filter((subject) => subject.active);
  const activeCategories = config.categories.filter((category) => category.active);
  const [unitId, setUnitId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [categorySubjectId, setCategorySubjectId] = useState("");
  const [categoryId, setCategoryId] = useState("");

  const unitName = (id: string) => config.units.find((unit) => unit.id === id)?.name ?? "Unidade inativa";
  const subjectName = (id: string) => config.subjects.find((subject) => subject.id === id)?.name ?? "Assunto inativo";
  const categoryName = (id: string) => config.categories.find((category) => category.id === id)?.name ?? "Categoria inativa";

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Card>
        <CardHeader><CardTitle className="text-lg">Unidade ↔ assunto</CardTitle><CardDescription>Define quais assuntos podem ser direcionados a cada unidade.</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 md:grid-cols-2">
            <Select value={unitId} onValueChange={setUnitId}><SelectTrigger><SelectValue placeholder="Selecione a unidade" /></SelectTrigger><SelectContent>{activeUnits.map((item) => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}</SelectContent></Select>
            <Select value={subjectId} onValueChange={setSubjectId}><SelectTrigger><SelectValue placeholder="Selecione o assunto" /></SelectTrigger><SelectContent>{activeSubjects.map((item) => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}</SelectContent></Select>
          </div>
          <Button disabled={!unitId || !subjectId} onClick={() => save({ method: "PUT", url: `${API}/unit-subjects`, data: { unitId, subjectId, active: true } })}><Plus className="mr-2 h-4 w-4" /> Vincular</Button>
          <div className="divide-y rounded-lg border">
            {config.unitSubjects.map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-2 p-3 text-sm">
                <span>{unitName(item.unitId)} → {subjectName(item.subjectId)}</span>
                <Button size="sm" variant="outline" onClick={() => save({ method: "PUT", url: `${API}/unit-subjects`, data: { unitId: item.unitId, subjectId: item.subjectId, active: !item.active } })}>{item.active ? "Inativar" : "Ativar"}</Button>
              </div>
            ))}
            {config.unitSubjects.length === 0 && <p className="p-3 text-sm text-muted-foreground">Nenhum vínculo cadastrado.</p>}
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle className="text-lg">Assunto ↔ categoria</CardTitle><CardDescription>Organiza categorias dentro de cada assunto.</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 md:grid-cols-2">
            <Select value={categorySubjectId} onValueChange={setCategorySubjectId}><SelectTrigger><SelectValue placeholder="Selecione o assunto" /></SelectTrigger><SelectContent>{activeSubjects.map((item) => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}</SelectContent></Select>
            <Select value={categoryId} onValueChange={setCategoryId}><SelectTrigger><SelectValue placeholder="Selecione a categoria" /></SelectTrigger><SelectContent>{activeCategories.map((item) => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}</SelectContent></Select>
          </div>
          <Button disabled={!categorySubjectId || !categoryId} onClick={() => save({ method: "PUT", url: `${API}/subject-categories`, data: { subjectId: categorySubjectId, categoryId, active: true } })}><Plus className="mr-2 h-4 w-4" /> Vincular</Button>
          <div className="divide-y rounded-lg border">
            {config.subjectCategories.map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-2 p-3 text-sm">
                <span>{subjectName(item.subjectId)} → {categoryName(item.categoryId)}</span>
                <Button size="sm" variant="outline" onClick={() => save({ method: "PUT", url: `${API}/subject-categories`, data: { subjectId: item.subjectId, categoryId: item.categoryId, active: !item.active } })}>{item.active ? "Inativar" : "Ativar"}</Button>
              </div>
            ))}
            {config.subjectCategories.length === 0 && <p className="p-3 text-sm text-muted-foreground">Nenhum vínculo cadastrado.</p>}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function AccessPanel({ config, save }: { config: AdminConfig; save: (operation: SaveOperation) => void }) {
  const [unitId, setUnitId] = useState("");
  const [userId, setUserId] = useState("");
  const [roleUserId, setRoleUserId] = useState("");
  const [roleName, setRoleName] = useState("");
  const [roleUnitId, setRoleUnitId] = useState("");
  const unitName = (id: string) => config.units.find((unit) => unit.id === id)?.name ?? "Unidade";
  const personName = (id: string) => config.availableUsers.find((user) => user.id === id)?.name ?? id;

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Card>
        <CardHeader><CardTitle className="text-lg">Responsáveis por unidade</CardTitle><CardDescription>Associe usuários existentes do HubLegis. Nenhuma conta ou senha é criada aqui.</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 md:grid-cols-2">
            <Select value={unitId} onValueChange={setUnitId}><SelectTrigger><SelectValue placeholder="Unidade administrativa" /></SelectTrigger><SelectContent>{config.units.filter((item) => item.active).map((item) => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}</SelectContent></Select>
            <Select value={userId} onValueChange={setUserId}><SelectTrigger><SelectValue placeholder="Usuário existente" /></SelectTrigger><SelectContent>{config.availableUsers.map((item) => <SelectItem key={item.id} value={item.id}>{item.name} · {item.email}</SelectItem>)}</SelectContent></Select>
          </div>
          <Button disabled={!unitId || !userId} onClick={() => save({ method: "PUT", url: `${API}/unit-users`, data: { unitId, userId, active: true } })}><Plus className="mr-2 h-4 w-4" /> Atribuir</Button>
          <div className="divide-y rounded-lg border">
            {config.unitUsers.map((item) => (
              <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                <span className="text-sm">{personName(item.userId)} · {unitName(item.unitId)}</span>
                <Button size="sm" variant="outline" onClick={() => save({ method: "PUT", url: `${API}/unit-users`, data: { unitId: item.unitId, userId: item.userId, active: !item.active } })}>{item.active ? "Revogar" : "Reativar"}</Button>
              </div>
            ))}
            {config.unitUsers.length === 0 && <p className="p-3 text-sm text-muted-foreground">Nenhuma atribuição cadastrada.</p>}
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle className="text-lg">Papéis funcionais</CardTitle><CardDescription>As permissões são verificadas no servidor em cada solicitação administrativa.</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3">
            <Select value={roleUserId} onValueChange={setRoleUserId}><SelectTrigger><SelectValue placeholder="Usuário existente" /></SelectTrigger><SelectContent>{config.availableUsers.map((item) => <SelectItem key={item.id} value={item.id}>{item.name} · {item.email}</SelectItem>)}</SelectContent></Select>
            <Select value={roleName} onValueChange={setRoleName}><SelectTrigger><SelectValue placeholder="Papel funcional" /></SelectTrigger><SelectContent>{roleOptions.map((role) => <SelectItem key={role} value={role}>{role}</SelectItem>)}</SelectContent></Select>
            <Select value={roleUnitId} onValueChange={setRoleUnitId}><SelectTrigger><SelectValue placeholder="Unidade (necessária para responsável)" /></SelectTrigger><SelectContent><SelectItem value="none">Sem unidade</SelectItem>{config.units.filter((item) => item.active).map((item) => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}</SelectContent></Select>
          </div>
          <Button disabled={!roleUserId || !roleName || (roleName === "UNIT_RESPONSIBLE" && (!roleUnitId || roleUnitId === "none"))} onClick={() => save({ method: "POST", url: `${API}/roles`, data: { userId: roleUserId, roleName, unitId: roleUnitId && roleUnitId !== "none" ? roleUnitId : null } })}><ShieldCheck className="mr-2 h-4 w-4" /> Conceder papel</Button>
          <div className="divide-y rounded-lg border">
            {config.roles.map((role) => (
              <div key={role.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                <div>
                  <p className="text-sm font-medium">{role.userName ?? role.userEmail ?? role.userId} · {role.roleName}</p>
                  <p className="text-xs text-muted-foreground">{role.unitName ?? "Escopo geral"} · {role.active ? "Ativo" : "Revogado"}</p>
                </div>
                {role.active && <Button size="sm" variant="outline" onClick={() => save({ method: "PATCH", url: `${API}/roles/${role.id}/revoke` })}>Revogar</Button>}
              </div>
            ))}
            {config.roles.length === 0 && <p className="p-3 text-sm text-muted-foreground">Nenhum papel atribuído.</p>}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function DeadlinesAndProtocols({ config, save }: { config: AdminConfig; save: (operation: SaveOperation) => void }) {
  const [domain, setDomain] = useState<Domain>("OUVIDORIA");
  const [typeId, setTypeId] = useState("all");
  const [days, setDays] = useState("30");
  const [extensionDays, setExtensionDays] = useState("0");
  const [effectiveFrom, setEffectiveFrom] = useState(new Date().toISOString().slice(0, 16));
  const [justification, setJustification] = useState("");
  const selectedTypes = config.types.filter((type) => type.domain === domain && type.active);

  function submitRule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!justification.trim()) return;
    save({
      method: "POST",
      url: `${API}/deadline-rules`,
      data: {
        domain,
        manifestationTypeId: typeId === "all" ? null : typeId,
        initialDays: Number(days),
        extensionDays: Number(extensionDays),
        extensionRequiresReason: true,
        effectiveFrom,
        justification: justification.trim(),
      },
    });
    setJustification("");
  }

  return (
    <div className="space-y-4">
      <Alert>
        <AlertTriangle className="h-4 w-4" />
        <AlertTitle>Configure os prazos conforme a regulamentação vigente da entidade</AlertTitle>
        <AlertDescription>Não foram presumidos prazos locais. Cada alteração cria uma nova versão e preserva as versões anteriores.</AlertDescription>
      </Alert>
      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-lg">Nova versão de prazo</CardTitle><CardDescription>Configure prazo inicial, eventual prorrogação, vigência e justificativa.</CardDescription></CardHeader>
          <CardContent>
            <form onSubmit={submitRule} className="space-y-3">
              <label><FieldLabel>Domínio</FieldLabel><Select value={domain} onValueChange={(value) => { setDomain(value as Domain); setTypeId("all"); }}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="OUVIDORIA">Ouvidoria</SelectItem><SelectItem value="ESIC">e-SIC</SelectItem></SelectContent></Select></label>
              <label><FieldLabel>Aplicação</FieldLabel><Select value={typeId} onValueChange={setTypeId}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Todos os tipos do domínio</SelectItem>{selectedTypes.map((type) => <SelectItem key={type.id} value={type.id}>{type.label}</SelectItem>)}</SelectContent></Select></label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label><FieldLabel>Prazo inicial (dias)</FieldLabel><Input type="number" min={1} max={3650} value={days} onChange={(event) => setDays(event.target.value)} required /></label>
                <label><FieldLabel>Prorrogação (dias)</FieldLabel><Input type="number" min={0} max={3650} value={extensionDays} onChange={(event) => setExtensionDays(event.target.value)} required /></label>
              </div>
              <label><FieldLabel>Início da vigência</FieldLabel><Input type="datetime-local" value={effectiveFrom} onChange={(event) => setEffectiveFrom(event.target.value)} required /></label>
              <label><FieldLabel>Justificativa</FieldLabel><Textarea minLength={8} maxLength={2000} value={justification} onChange={(event) => setJustification(event.target.value)} required /></label>
              <Button type="submit" disabled={!justification.trim()}><Clock3 className="mr-2 h-4 w-4" /> Criar versão</Button>
            </form>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-lg">Histórico de regras</CardTitle><CardDescription>As regras são somente de inclusão; uma versão antiga não é sobrescrita.</CardDescription></CardHeader>
          <CardContent className="max-h-[600px] space-y-3 overflow-auto">
            {config.deadlineRules.map((rule) => (
              <div key={rule.id} className="rounded-lg border p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-medium">{rule.domain} · v{rule.version}</p>
                  <Badge variant="secondary">{rule.initialDays} dias{rule.extensionDays ? ` + ${rule.extensionDays}` : ""}</Badge>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{config.types.find((type) => type.id === rule.manifestationTypeId)?.label ?? "Todos os tipos"}</p>
                <p className="mt-1 text-sm">{rule.justification}</p>
                <p className="mt-2 text-xs text-muted-foreground">Vigência: {new Date(rule.effectiveFrom).toLocaleString("pt-BR")}</p>
              </div>
            ))}
            {config.deadlineRules.length === 0 && <p className="text-sm text-muted-foreground">Nenhuma regra configurada.</p>}
          </CardContent>
        </Card>
        {config.protocols.map((protocol) => <ProtocolCard key={protocol.domain} protocol={protocol} save={save} />)}
      </div>
    </div>
  );
}

function ProtocolCard({ protocol, save }: { protocol: Protocol; save: (operation: SaveOperation) => void }) {
  const [prefix, setPrefix] = useState(protocol.prefix);
  const [length, setLength] = useState(String(protocol.randomCodeLength));
  const [alphabet, setAlphabet] = useState(protocol.alphabet);
  const [privacyPolicyUrl, setPrivacyPolicyUrl] = useState(protocol.privacyPolicyUrl ?? "");
  return (
    <Card>
      <CardHeader><CardTitle className="text-lg">Protocolo · {protocol.domain}</CardTitle><CardDescription>Parâmetros do protocolo e da política de privacidade do portal do cidadão.</CardDescription></CardHeader>
      <CardContent>
        <form className="grid gap-3 sm:grid-cols-3" onSubmit={(event) => {
          event.preventDefault();
          save({ method: "PATCH", url: `${API}/protocols/${protocol.domain}`, data: { prefix: prefix.toUpperCase(), randomCodeLength: Number(length), alphabet: alphabet.toUpperCase(), privacyPolicyUrl: privacyPolicyUrl.trim() || null } });
        }}>
          <label><FieldLabel>Prefixo</FieldLabel><Input value={prefix} onChange={(event) => setPrefix(event.target.value)} maxLength={8} required /></label>
          <label><FieldLabel>Tamanho do código aleatório</FieldLabel><Input type="number" min={6} max={12} value={length} onChange={(event) => setLength(event.target.value)} required /></label>
          <label><FieldLabel>Alfabeto sem caracteres ambíguos</FieldLabel><Input value={alphabet} onChange={(event) => setAlphabet(event.target.value)} maxLength={40} required /></label>
          <label><FieldLabel>Política de privacidade da entidade (HTTPS, opcional)</FieldLabel><Input type="url" value={privacyPolicyUrl} onChange={(event) => setPrivacyPolicyUrl(event.target.value)} maxLength={2048} pattern="https://.*" /></label>
          <div className="sm:col-span-3"><Button type="submit"><Check className="mr-2 h-4 w-4" /> Salvar parâmetros</Button></div>
        </form>
      </CardContent>
    </Card>
  );
}

function WorkflowPanel({ config }: { config: AdminConfig }) {
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      {(["OUVIDORIA", "ESIC"] as const).map((domain) => {
        const states = config.states.filter((state) => state.domain === domain);
        const transitions = config.transitions.filter((transition) => transition.domain === domain);
        return (
          <Card key={domain}>
            <CardHeader><CardTitle className="text-lg">{domain === "OUVIDORIA" ? "Estados da Ouvidoria" : "Estados do e-SIC"}</CardTitle><CardDescription>Estados e transições disponíveis para o fluxo de atendimento.</CardDescription></CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap gap-2">{states.map((state) => <Badge key={state.id} variant={state.initial ? "default" : state.terminal ? "secondary" : "outline"}>{state.label}{state.initial ? " · inicial" : state.terminal ? " · final" : ""}</Badge>)}</div>
              <div className="space-y-2">
                <h3 className="text-sm font-semibold">Transições permitidas na fundação</h3>
                {transitions.map((transition) => {
                  const from = states.find((state) => state.code === transition.fromState)?.label ?? transition.fromState;
                  const to = states.find((state) => state.code === transition.toState)?.label ?? transition.toState;
                  return <div key={transition.id} className="flex flex-wrap items-center gap-2 text-sm"><span>{from} → {to}</span><span className="text-muted-foreground">· {transition.action}</span>{transition.adminOnly && <Badge variant="secondary">Administração</Badge>}</div>;
                })}
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

function AuditPanel() {
  const { data: events = [], isLoading, error, refetch } = useQuery<AuditEvent[]>({
    queryKey: [`${API}/audit`],
  });
  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div><CardTitle className="text-lg">Auditoria do módulo</CardTitle><CardDescription>Últimos 200 eventos. O histórico é append-only e os registros não podem ser editados ou apagados.</CardDescription></div>
        <Button variant="outline" size="sm" onClick={() => void refetch()}><RefreshCw className="mr-2 h-4 w-4" /> Atualizar</Button>
      </CardHeader>
      <CardContent>
        {isLoading && <p className="text-sm text-muted-foreground">Carregando eventos…</p>}
        {error && <Alert variant="destructive"><AlertTitle>Auditoria indisponível</AlertTitle><AlertDescription>{error.message}</AlertDescription></Alert>}
        {!isLoading && !error && events.length === 0 && <p className="text-sm text-muted-foreground">Nenhum evento registrado.</p>}
        <div className="space-y-2">
          {events.map((event) => (
            <details key={event.id} className="rounded-lg border p-3">
              <summary className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <span className="font-semibold">{event.action}</span>
                <span>{event.entityType}{event.entityId ? ` · ${event.entityId}` : ""}</span>
                <span className="text-muted-foreground">{event.actorId ?? "Sistema"} · {new Date(event.createdAt).toLocaleString("pt-BR")}</span>
              </summary>
              {(event.beforeState !== null || event.afterState !== null || event.requestId !== null) && (
                <div className="mt-3 grid gap-3 border-t pt-3 md:grid-cols-2">
                  {event.beforeState !== null && <pre className="overflow-auto rounded bg-slate-50 p-2 text-xs">Antes: {JSON.stringify(event.beforeState, null, 2)}</pre>}
                  {event.afterState !== null && <pre className="overflow-auto rounded bg-slate-50 p-2 text-xs">Depois: {JSON.stringify(event.afterState, null, 2)}</pre>}
                  {event.requestId && <p className="text-xs text-muted-foreground md:col-span-2">Request ID: {event.requestId}</p>}
                </div>
              )}
            </details>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

export default function OuvidoriaEsicSettings() {
  const { toast } = useToast();
  const {
    data: access,
    isLoading: accessLoading,
    error: accessError,
  } = useQuery<AccessInfo>({ queryKey: [`${API}/access`] });
  const { data, isLoading, error, refetch, isFetching } = useQuery<AdminConfig>({
    queryKey: [`${API}/config`],
    enabled: access?.canManage === true,
  });
  const saveMutation = useMutation({
    mutationFn: async ({ method, url, data: body }: SaveOperation) => {
      const response = await apiRequest(method, url, body);
      return response.json();
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: [`${API}/config`] });
      toast({ title: "Configuração salva", description: "A alteração foi registrada na auditoria do módulo." });
    },
    onError: (failure: Error) => toast({ variant: "destructive", title: "Não foi possível salvar", description: failure.message }),
  });
  const save = (operation: SaveOperation) => saveMutation.mutate(operation);

  if (accessLoading) {
    return <div className="flex min-h-64 items-center justify-center text-sm text-muted-foreground">Verificando permissões…</div>;
  }
  if (accessError || !access) {
    return (
      <div className="space-y-4">
        <Alert variant="destructive">
          <Shield className="h-4 w-4" />
          <AlertTitle>Sem acesso ao módulo</AlertTitle>
          <AlertDescription>{accessError?.message ?? "A conta não possui um papel funcional ativo no módulo."}</AlertDescription>
        </Alert>
      </div>
    );
  }
  if (!access.canManage) {
    return (
      <main className="mx-auto max-w-7xl space-y-5 pb-10">
        <Link href="/settings" className="text-sm font-medium text-blue-700 hover:underline">Voltar às configurações</Link>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Configurações da Ouvidoria &amp; e-SIC</h1>
        {access.canViewAudit ? <AuditPanel /> : (
          <Alert variant="destructive">
            <Shield className="h-4 w-4" />
            <AlertTitle>Configurações restritas</AlertTitle>
            <AlertDescription>Seu papel permite o atendimento de manifestações, mas não a configuração do módulo.</AlertDescription>
          </Alert>
        )}
      </main>
    );
  }
  if (isLoading) {
    return <div className="flex min-h-64 items-center justify-center text-sm text-muted-foreground">Carregando configurações do módulo…</div>;
  }
  if (error || !data) {
    return (
      <div className="space-y-4">
        <Alert variant="destructive">
          <Shield className="h-4 w-4" />
          <AlertTitle>Acesso ou carregamento indisponível</AlertTitle>
          <AlertDescription>{error?.message ?? "O servidor não retornou as configurações."}</AlertDescription>
        </Alert>
        <Button variant="outline" onClick={() => void refetch()}><RefreshCw className="mr-2 h-4 w-4" /> Tentar novamente</Button>
      </div>
    );
  }

  return (
    <main className="mx-auto max-w-7xl space-y-6 pb-10">
      <nav aria-label="Navegação de configurações" className="flex flex-wrap gap-4 text-sm font-medium text-blue-700"><Link href="/settings" className="hover:underline">Todas as configurações</Link><Link href="/ouvidoria-esic" className="hover:underline">Atendimento de manifestações</Link></nav>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm font-medium text-blue-700"><ShieldCheck className="h-4 w-4" /> Configurações do módulo</div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Configurações da Ouvidoria &amp; e-SIC</h1>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">Gerencie cadastros, vínculos, responsáveis, permissões, prazos, protocolos e auditoria do módulo.</p>
        </div>
        <Button variant="outline" onClick={() => void refetch()} disabled={isFetching}><RefreshCw className={`mr-2 h-4 w-4 ${isFetching ? "animate-spin" : ""}`} /> Atualizar configurações</Button>
      </header>

      <Alert>
        <AlertTriangle className="h-4 w-4" />
        <AlertTitle>Regras administrativas</AlertTitle>
        <AlertDescription>As regras de prazo precisam ser definidas conforme a regulamentação local. Cadastros utilizados devem ser inativados em vez de excluídos.</AlertDescription>
      </Alert>

      <Tabs defaultValue="types" className="space-y-4">
        <div className="overflow-x-auto pb-1">
          <TabsList className="h-auto min-w-max">
            {data.permissions.canManage && <TabsTrigger value="types">Tipos</TabsTrigger>}
            {data.permissions.canManage && <TabsTrigger value="units">Unidades</TabsTrigger>}
            {data.permissions.canManage && <TabsTrigger value="subjects">Assuntos e categorias</TabsTrigger>}
            {data.permissions.canManage && <TabsTrigger value="links">Vínculos</TabsTrigger>}
            {data.permissions.canManage && <TabsTrigger value="access">Responsáveis e RBAC</TabsTrigger>}
            {data.permissions.canManage && <TabsTrigger value="rules">Prazos e protocolo</TabsTrigger>}
            <TabsTrigger value="states">Estados base</TabsTrigger>
            {data.permissions.canViewAudit && <TabsTrigger value="audit">Auditoria</TabsTrigger>}
          </TabsList>
        </div>
        {data.permissions.canManage && <TabsContent value="types"><TypesPanel types={data.types} save={save} /></TabsContent>}
        {data.permissions.canManage && <TabsContent value="units">
          <LookupEditor title="Unidades administrativas" description="Cadastre secretarias e departamentos que poderão receber assuntos." endpoint="units" records={data.units} noun="unidade" save={save} />
        </TabsContent>}
        {data.permissions.canManage && <TabsContent value="subjects">
          <div className="grid gap-4 xl:grid-cols-2">
            <LookupEditor title="Assuntos" description="Assuntos que podem ser relacionados a unidades administrativas." endpoint="subjects" records={data.subjects} noun="assunto" save={save} />
            <LookupEditor title="Categorias" description="Categorias reutilizáveis associadas a assuntos." endpoint="categories" records={data.categories} noun="categoria" save={save} />
          </div>
        </TabsContent>}
        {data.permissions.canManage && <TabsContent value="links"><RelationshipPanel config={data} save={save} /></TabsContent>}
        {data.permissions.canManage && <TabsContent value="access"><AccessPanel config={data} save={save} /></TabsContent>}
        {data.permissions.canManage && <TabsContent value="rules"><DeadlinesAndProtocols config={data} save={save} /></TabsContent>}
        <TabsContent value="states"><WorkflowPanel config={data} /></TabsContent>
        {data.permissions.canViewAudit && <TabsContent value="audit"><AuditPanel /></TabsContent>}
      </Tabs>

      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Clock3 className="h-3.5 w-3.5" />
        {saveMutation.isPending ? "Salvando…" : "Toda alteração administrativa é registrada em evento append-only."}
      </div>
    </main>
  );
}
