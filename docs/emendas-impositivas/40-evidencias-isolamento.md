# 40 — Evidências de isolamento do ambiente

## Preparação das gravações do módulo em Production — 10 nov 2026

O usuário escolheu que o aplicativo publicado grave diretamente no banco Production; não autorizou espelhar registros de Development. O Development permanece em `heliumdb`.

Uma consulta somente-leitura de metadados confirmou `heliumdb` com as 11 tabelas e 7 colunas requeridas pelo cadastro. Production respondeu `neondb`, mas tem somente 8 dessas tabelas e nenhuma das 7 colunas adicionais necessárias; faltam as três tabelas de catálogos e as colunas de cadastro/ligação parlamentar. Nenhum dado de negócio foi consultado.

O código agora permite registrar as rotas no runtime publicado somente com `APP_RUNTIME_MODE=production` e `REPLIT_DEPLOYMENT=1`. Antes de qualquer operação, confere o nome real do banco e bloqueia o módulo se o esquema estiver incompleto. As rotas continuam protegidas por login e perfil administrador. `.replit` define o nome esperado da Production como `neondb`.

**Estado: ainda não publicar/usar gravações produtivas.** O próximo Publish deve aplicar e revisar o diff de esquema. Não escolher substituição dos dados de Production. Esta etapa não executou DDL/DML em Production, não copiou registros de Development e não publicou o aplicativo.

## Validação final — resultado vigente

Esta seção substitui os resultados históricos abaixo onde houver diferença. O responsável confirmou visualmente dois bancos; a confirmação foi complementada por SELECTs de metadados nos ambientes gerenciados. Não foram lidos registros de negócio, sessões ou credenciais.

| Verificação | Evidência atual | Resultado |
|---|---|---|
| Existência de bancos distintos | Development: `current_database()=heliumdb`, OID `40960`; Production: `neondb`, OID `16395`. | **PASS** |
| Uso efetivo pelos runtimes | App, Drizzle e store PostgreSQL referenciam `DATABASE_URL`; ferramenta informa chave runtime-managed. Consultas pela ferramenta não executam pelo pool da aplicação publicada e não comprovam overrides. | **BLOCKED** |
| Sessões no banco correto | Tabela `public.sessions` existe nos dois bancos. Isso não demonstra qual store atende cada runtime. | **BLOCKED** |
| Segredos de sessão independentes | Existência de `SESSION_SECRET` confirmada sem valor; independência dos valores não atestada. | **BLOCKED** |
| Cookies sem interferência | Ambas as configurações são host-only, sem `Domain` explícito; preview e publicação têm hosts distintos. Há dois middlewares de sessão: o primeiro em `routes.ts` sem store explícito e com fallback de secret; o segundo em `replitAuth.ts` com PostgreSQL. Express pode manter a sessão já inicializada pelo primeiro, impedindo assumir que o segundo store é efetivo. | **BLOCKED** |
| Migrations protegidas por ambiente | `drizzle.config.ts` depende apenas de `DATABASE_URL`. `registerRoutes` pode aplicar `0010_optional_user_email.sql` e `0012_event_exercise.sql` ao iniciar. Não há validação de alvo nesses caminhos. | **FAIL** |
| Inicialização sem escrita | `server/index.ts` chama setup de usuário, importação de formulário, correção de datas e `setval` de sequências antes de servir. Não reiniciado nesta análise. | **FAIL** |
| R2 isolado | Configuração compartilhada `camaraurania`; PUT em documentos/notícias/lotes/licitações, DELETE nos adaptadores que fazem remoção/limpeza. Nenhuma guarda dev comprovada. | **FAIL** |
| App Storage isolado | Adaptador gera URLs assinadas de upload e manipula permissões; plataforma compartilha storage entre dev/prod. | **FAIL** |
| Serviços externos simulados | `registerProcurementRoutes` constrói `ResendContractDelivery` e chama `startContractNotices`, que dispara imediatamente e a cada cinco minutos, sem guarda de ambiente nesses pontos. | **FAIL** |
| Publicação identificada | Serviço informa Autoscale publicado com build bem-sucedido; `.replit` define build/start. Isso não atesta o código exato nem a conexão da revisão atualmente publicada. | **PASS** (mecanismo); **BLOCKED** (alvo efetivo) |
| Inspeção sem escrita externa | Apenas metadados de ambiente/publicação, SELECTs e documentação oficial; nenhuma mutation, upload, migration, seed, reinício ou deploy. | **PASS** |

Consulta executada separadamente com `environment=development` e `environment=production`:

```sql
SELECT current_database() AS database_name,
       (SELECT oid::text FROM pg_database WHERE datname = current_database()) AS database_oid,
       current_setting('transaction_read_only') AS transaction_read_only,
       to_regclass('public.sessions') IS NOT NULL AS sessions_table_present;
```

Retornos: Development `heliumdb,40960,off,t`; Production `neondb,16395,on,t`.
O `off` descreve a sessão de consulta dev, não uma escrita executada. O `on` corresponde ao acesso de leitura da ferramenta em produção, não prova que a aplicação publicada é read-only. OIDs não são identificadores globalmente únicos; os resultados foram obtidos em contextos gerenciados separados, corroborando a confirmação do responsável.

**Conclusão vigente: BLOCKED.** Dois bancos existem, mas uso efetivo, sessões e proteções contra efeitos produtivos ainda não aprovados. Modo simulado especificado em `39`, não implementado.

## Inspeção anterior (histórico; não representa as consultas atuais)

**Data da inspeção:** 6 de novembro de 2026.  
**Método:** análise estática, leitura dos metadados de existência de secrets (sem valores), leitura de configurações não sensíveis e consulta à documentação oficial do Replit. Nenhuma conexão de banco/storage/integração foi iniciada.

## Matriz de isolamento

| Requisito | Evidência observada | Status | O que falta |
|---|---|---|---|
| Identificar a execução de desenvolvimento | `package.json` executa `npm run dev` com `NODE_ENV=development`; `.replit` configura `Start application` como `npm run dev`; o workspace é `rest-express` da instalação Urânia. | **PASS — somente identificação do modo** | Isso não atesta isolamento de dados. |
| PostgreSQL exclusivo de desenvolvimento | `.replit` declara módulo PostgreSQL; a documentação oficial do Replit informa DBs Development/Production separados por padrão. Código usa `DATABASE_URL` com o cliente Neon HTTP; metadados reportam `DATABASE_URL` runtime-managed/existente e `NEON_DATABASE_URL` existente. | **BLOCKED** | Não foi possível identificar o banco/endpoint efetivamente usado por cada runtime sem ler valores de conexão. Owner deve verificar os IDs de Development/Production e confirmar que um secret customizado não os substitui. Nenhuma consulta SQL foi feita. |
| Sessões separadas | `connect-pg-simple` usa `DATABASE_URL` e a tabela `sessions`; metadados de segredo mostram `SESSION_SECRET` existente em escopo compartilhado. | **BLOCKED** | Não foi comparado valor de chave nem confirmado store distinto no runtime publicado. Owner deve verificar Project Editor e Production app secrets sem divulgar valores. |
| Replit App Storage exclusivo | `.replit` declara bucket default para App Storage. A documentação oficial afirma que App Storage é compartilhado entre Development e Production do mesmo Replit App. | **FAIL** | O recurso atual não atende isolamento entre esses ambientes. Não usar em testes de escrita; usar mock ou recurso exclusivo aprovado. |
| Cloudflare R2 isolado e sem escrita dev | `.replit` tem `CLOUDFLARE_R2_BUCKET=camaraurania` e `PROCUREMENT_STORAGE_PROVIDER=r2` em `[userenv.shared]`; metadados de desenvolvimento e produção retornaram esses mesmos valores compartilhados. Os adaptadores R2 de `news`, `documents`, `bulkRecords` e `procurement` contêm PUT/DELETE; não foi localizada guarda `NODE_ENV` neles. | **FAIL** | Escrita no bucket da Câmara não está bloqueada por configuração comprovada. Não chamar R2. Owner deve aprovar mock/local ou bucket de teste separado e impedir uso do bucket compartilhado. |
| Segredos exclusivos | `viewEnvVars` foi consultado com tipo `secret`, que informa somente existência: `SESSION_SECRET` e `NEON_DATABASE_URL` existem em escopo compartilhado; `DATABASE_URL` foi reportado como runtime-managed/existente. Nenhum valor foi acessado. | **BLOCKED** | A existência não revela valor, override, escopo efetivo nem alvo. Owner deve conferir escopos e separação no editor/Publishing e registrar apenas metadados não secretos. |
| Integrações externas inativas/simuladas | Projeto declara conectores de database e object storage; há R2 via Cloudflare connector, OIDC Replit, Resend e código para integrações externas. Não foram vistos adaptadores universais mock/desativação. | **BLOCKED** | Mapear configuração efetiva por runtime e desativar/simular chamadas de teste. Nenhuma integração foi chamada. |
| Ausência de endereços de escrita de produção no dev | A aplicação lê `DATABASE_URL`; R2 usa configuração `shared`; `.replit` define também execução de publicação com `NODE_ENV=production`. | **BLOCKED** | Não há prova suficiente de que todo destino de escrita do Project Editor seja distinto de Production. Não testar conectividade nem gravar para confirmar. |
| Scripts seguros | `package.json` tem `db:push`, `procurement:notify` e comandos de testes/E2E. | **BLOCKED** | Revisão completa de efeitos dos scripts ainda necessária; nada foi executado. |
| Nenhuma mudança produtiva nesta análise | Não houve alteração de ambiente, chamada de escrita, migration, seed, deploy ou acesso a dados. | **PASS** | Manter a restrição até autorização futura. |

## Leitura das evidências

- **Banco:** Replit documenta uma separação automática entre Development e Production, mas essa capacidade de plataforma não confirma, sozinha, que o valor efetivo lido pelo app seja o banco de Development. A conexão Neon/customizada deve ser distinguida da conexão gerenciada no painel, sem revelar URL/credenciais. `NEON_DATABASE_URL` não foi encontrada como variável usada no código consultado; a aplicação usa `DATABASE_URL`.
- **Secrets:** metadados de existência não informam nem comparam valores. Nenhum segredo foi impresso, solicitado, copiado ou testado.
- **Storage:** há evidência positiva de configuração R2 `shared` para o bucket `camaraurania`; adicionalmente, App Storage do projeto não separa dev/prod, segundo documentação oficial.
- **Execução:** o rótulo `NODE_ENV=development` e o endereço de preview não são provas de isolamento.

## Fontes oficiais consultadas

- [Bancos de desenvolvimento e produção no Replit](https://docs.replit.com/features/data-and-storage/development-and-production)
- [Secrets e configurações do Replit](https://docs.replit.com/core-concepts/project-editor/app-setup/secrets)
- [App Storage do Replit](https://docs.replit.com/features/data-and-storage/object-storage)

**Resultado da verificação:** requisitos críticos não comprovados; App Storage e configuração R2 atual não isolam o ambiente. Fase A permanece **BLOCKED**.
