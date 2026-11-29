# 05 — Modelo lógico proposto

**Proposta conceitual, não schema aprovado.** Não foram criados modelos executáveis, tabelas, constraints, migrations ou dados. Todo registro operacional terá UUID imutável; identificadores externos ficam em colunas separadas. Valores monetários usam `numeric`, datas/timestamps explícitos e fusos documentados.

## Escopo e chaves

- `tenant_id UUID NOT NULL` em cada raiz e dado sensível; validação server-side e FK composta `(tenant_id, id)` em relações entre domínios.
- `institution_id UUID NOT NULL` e `scope enum`: `LEGISLATIVE`, `EXECUTIVE`, `SHARED` onde cabível. Compartilhado não significa privilégio.
- Emenda tem chave `(tenant_id, id)`, chave pública distinta e código externo opcional; única por exercício/código quando a norma assim permitir.
- Log financeiro tem chave imutável UUID, `source_system`, `source_event_id`, `idempotency_key` única por tenant, valor e moeda; snapshots financeiros são derivados e reconciliáveis.
- `created_at/updated_at timestamptz`, `created_by/updated_by`, versionamento otimista e tombstone lógico apenas onde permitido. Eventos decisórios e financeiros não são eliminados/alterados; corrigir por contraevento.
- Anexos guardam chave opaca e namespace/tenant no storage, hash, versão, MIME verificado, tamanho, classificação, datas e autoria. Link não público por padrão.
- O modelo não armazena credencial bancária; eventual conta aparece por FK/identificador mascarado e somente em área restrita.

## Entidades (30)

| # / entidade proposta | Responsabilidade; campos principais e tipos | Relacionamentos, chaves/índices e constraints | Escopo, auditoria/exclusão, classificação |
|---|---|---|---|
| 1 `budget_exercises` | `id UUID`, `tenant_id`, `year smallint`, `starts_on/ends_on date`, estado. | UNIQUE `(tenant_id, year)`; relaciona regra, quota, emenda, dotação. | Público o ano; edição versionada, não apagar com vínculo. |
| 2 `normative_rules` | `id`, exercício, esfera/modalidade, `valid_from/to date`, tipo/regra `jsonb` tipado no app, fonte/título/artigo/hash, aprovador. | UNIQUE tenant/exercício/esfera/modalidade/chave/vigência; FK 1; check intervalo e regra versionada. | Fonte publicável, autor/aprovador interno; revogação histórica. |
| 3 `parliamentary_quotas` | `id`, exercise, mandate, valor/percentual `numeric`, finalidade/fração saúde quando localmente exigida, método de base e snapshot de cálculo. | FK a exercício/mandato; unique regra por autor; CHECK valor não negativo e teto validado. | Publicação aprovada; mudança gera versão + auditoria. |
| 4 `amendments` | `id`, `public_id`, exercício, tenant/institution, autor responsável, number external, `status`, purpose/object/justification, totais `numeric`, versão. | UNIQUE tenant/public_id; índice exercise/status; FK composta; evitar duplicidade externa por escopo. | Campos públicos e operacionais separados; exclusão física proibida após protocolo. |
| 5 `amendment_authors` | amendment/mandate, função (`author/coauthor` conforme norma), percentuais/participação quando necessários, declaração/assinatura. | PK composta amendment + mandate + role; proibir autor repetido e mandato inválido na data. | Autoria pública conforme lei; assinatura/documento pode ser restrito. |
| 6 `parliamentary_mandates` | pessoa institucional/user, legislatura, office, início/fim, situação, chave externa. | UNIQUE institucional/mandato/identificador; FK para instituição/exercício; datas válidas. | Dados institucionais; histórico sem excluir. |
| 7 `beneficiaries` | natureza jurídica, razão/nome, `cnpj/cpf` criptografado/mascarado conforme política, registro/cadastro externo, contatos segregados. | UNIQUE tenant + identificador normalizado (quando permitido); índice de busca protegido. | Identidade fiscal interna/restrita; API pública permite somente allowlist. |
| 8 `appropriations` | exercício/LOA, unidade orçamentária, programa, ação, natureza da despesa, fonte/código aplicação, dotação/valor `numeric`, external code. | UNIQUE tenant/exercício/códigos de classificação; FK 1; saldo não editável diretamente. | Parcela classificatória pública; alterações versionadas e vinculadas a ato. |
| 9 `resource_sources` | esfera (municipal/estadual/federal/other), órgão concedente, origem/modalidade, transfer id, normativa de referência. | UNIQUE por tenant/origem/ID externo; FK para instituição/exercício; segregação de origem. | Origem e dados públicos; documentos autenticados restritos. |
| 10 `amendment_destinations` | emenda, beneficiário/unidade/programa, `numeric` alocado, finalidade/local, percentual, classificação. | FK compostas; soma das alocações ≤ valor disponível, enforce transacional. | Público minimizado; registro imutável após ato. |
| 11 `work_plans` | emenda/beneficiário/instrumento, objeto, metas, público-alvo, etapas, custos `numeric`, cronograma, vigência, revisão/status. | FK amendment/beneficiary; unique versão por emenda; validar metas e cronograma. | Versão aprovada publicável tratada; rascunho e dados internos restritos. |
| 12 `technical_analyses` | tipo técnico/jurídico/orçamentário, objeto revisado, versão, conclusão, fundamento, parecerista, timestamp, assinatura/metadados. | FK ao plano/emenda; índice por estado e responsável; parecer nunca atualizado in place depois de emitido. | Interno até publicação/ato; anexos com classificação. |
| 13 `technical_impediments` | classe legal, fato, requisito, evidência, data, responsável, comunicação/resposta, decisão/status. | FK amendment/analysis; regra de impedir o próximo estado sem decisão/saneamento conforme norma. | Motivação e documentos; públicos após revisão. |
| 14 `reallocations` | programming source/destination, valores `numeric`, motivo, base legal, autor, atos de aprovação, vigência. | FKs amendment e dotação; soma com limite do saldo em transação; origem não apagada. | Evidência pública; evento compensatório, sem editar legado. |
| 15 `workflows` | tenant/exercício/modality/version, estado inicial/final, matriz de transição permitida e fundamento. | UNIQUE versão; etapas validadas contra normativa; tenant-aware. | Configuração de administração; alterações aprovadas e versionadas. |
| 16 `workflow_events` | entidade, evento/ação, from/to, ator, timestamp, motivo, request id, dados minimizados. | FK lógica composta ao agregado; índice por emenda/tempo; append-only; idempotência de comando. | Auditoria restrita; nunca exclusão comum. |
| 17 `legal_opinions` | órgão, parecerista, tipo, conclusão, ementa, fundamento, assinatura, documento/versionamento. | FK a emenda/estado; protocolo único; data e versão verificáveis. | Texto pode ter classificação/reserva; divulgar sumário e fundamento quando cabível. |
| 18 `domain_events` | evento de integração/processo, origin, external key, correlation, `occurred_at`, receivedAt, payload reference/hash, result. | UNIQUE idempotency key; payload minimizado/encrypted; estado de processamento enumerado. | Logs restritos, sem credencial/dado excessivo; retenção política. |
| 19 `documents` | owner entity/type/id, storage key, name, MIME real, size, hash, category, version, uploaded_by, classification, scan status. | FK/associação não permite cruzar tenant; unique hash opcional por versão; limite MIME/tamanho. | Restrito inicialmente; publicação é ação distinta e auditada; never public-by-default. |
| 20 `legal_instruments` | tipo de instrumento, número/data/partes, vigência, objeto, valor `numeric`, arquivo/assinatura, status. | FK emenda, source, beneficiary; datas e versão; número externo escopado. | Publicar atos públicos; dados da contraparte minimizados. |
| 21 `transfers` | esfera/modality, transfer source external ID, valor/data, instrumento/plataforma, plano link, recebido/devolvido. | Unique origin + external ID; ledger relationships; idempotência. | Público financeiro; comprovante/conta restritos. |
| 22 `linked_bank_accounts` | referência externa/mascarada, tenant/ente/titular, origem de recurso, vigência, conta específica required/dispensed basis. | Nunca replicar secrets; access restricted; conta ativa e permitida por modalidade; token externo opcional. | Altamente restrita; registrar somente identificadores necessários. |
| 23 `commitments` | identificador/empenho, exercício, data, fornecedor, valor `numeric`, fonte/dotação, arquivo. | UNIQUE tenant/exercício/número; FK amendment/appropriation/source; saldo atômico. | Financeiro público nos limites legais; eventos de estorno separados. |
| 24 `liquidations` | commitment, identificador, parcela, valor, atesto, data, recebimento/medição. | FK compromisso; parcela/id externa idempotente; valor líquido acumulado ≤ saldo. | Público minimizado; comprovante classificado. |
| 25 `payments` | liquidation/commitment, ordem, valor, data, comprovante, status efetivo, destination and bank ref. | Idempotency unique per source event; cannot exceed settled balance; corrections contraentries. | Monto/public reference public; personal/banking identifiers restricted. |
| 26 `financial_adjustments` | tipo anulação/devolução/estorno, original event, contra valor, data, documento, reason. | FK ao lançamento original; unique adjustment source event; reconciliação serializável. | Append-only; nunca apagar original. |
| 27 `payables_in_arrears` | exercício original, commitment, saldo, base legal/status, inscrição/cancelamento/pagamento. | FK commitment/exercise; unique per source/accounting record; enforce conditions by validated policy. | Public ledger; no rewrite original exercise. |
| 28 `performance_goals` | plano, indicador, unit of measure, target, baseline, due date, method. | FK plan; unique plan/indicator/version; no aggregate across units incorrectly. | Public metadata, definitions verifiable. |
| 29 `deliveries` | goal, period, quantity, evidence, location, accepted by, timestamp, correction reference. | FK goal; check quantity/unit; unique external proof; correction creates new event. | Publish reviewed proof; personal data minimized. |
| 30 `accountability_submissions` | beneficiary/executor, plan, period, version, values and narrative, evidence set, reviewer/status/decision. | FK instrument/plan; unique submission+version; preserve original; close only reconciled. | Mixed classification; redacted public version is separate. |

## Relações principais

```mermaid
erDiagram
  TENANT ||--o{ INSTITUTION : contains
  TENANT ||--o{ BUDGET_EXERCISE : owns
  BUDGET_EXERCISE ||--o{ NORMATIVE_RULE : versions
  BUDGET_EXERCISE ||--o{ PARLIAMENTARY_QUOTA : defines
  PARLIAMENTARY_MANDATE ||--o{ AMENDMENT_AUTHOR : authors
  AMENDMENT ||--|{ AMENDMENT_AUTHOR : has
  AMENDMENT ||--o{ AMENDMENT_DESTINATION : allocates
  BENEFICIARY ||--o{ AMENDMENT_DESTINATION : receives
  APPROPRIATION ||--o{ AMENDMENT_DESTINATION : funds
  AMENDMENT ||--o{ WORK_PLAN : planned_by
  WORK_PLAN ||--o{ TECHNICAL_ANALYSIS : assessed_by
  AMENDMENT ||--o{ TECHNICAL_IMPEDIMENT : blocked_by
  AMENDMENT ||--o{ REALLOCATION : adjusted_by
  AMENDMENT ||--o{ WORKFLOW_EVENT : tracks
  AMENDMENT ||--o{ DOCUMENT : evidenced_by
  AMENDMENT ||--o{ TRANSFER : funded_by
  AMENDMENT ||--o{ COMMITMENT : executed_by
  COMMITMENT ||--o{ LIQUIDATION : settled_by
  LIQUIDATION ||--o{ PAYMENT : paid_by
  PAYMENT ||--o{ FINANCIAL_ADJUSTMENT : corrected_by
  WORK_PLAN ||--o{ PERFORMANCE_GOAL : measures
  PERFORMANCE_GOAL ||--o{ DELIVERY : receives
  WORK_PLAN ||--o{ ACCOUNTABILITY_SUBMISSION : reported_by
```

`TENANT`, `INSTITUTION`, actor/account, source system and archival policies are infrastructure/reference entities required by the proposed model; the 30 rows above count the business entities requested, not the full foundational schema. They are **not** confirmed to exist in the current repository. The ER is conceptual; final cardinalities and constraints depend on legal workflow, chart of accounts and external identifier sources.

## Proibições e decisões pendentes

- Não usar `float`/`double precision` para dinheiro, status financeiro calculado sem ledger ou soft-delete para apagar evidência.
- Não atrelar a emenda ao usuário operador como substituto do autor parlamentar.
- Não armazenar o mesmo registro de origem federal como se fosse orçamento municipal; manter modalidade e trilha distintas.
- Não incluir conta bancária, CPF integral, segredo, arquivo ou payload privado na API/transparência.
- Antes de DDL: aprovar tenant/realm, base de identificadores, cardinalidades de múltiplas dotações/beneficiários, reprocessamento, classificação arquivística, retenção, fonte contábil e reconciliador.
