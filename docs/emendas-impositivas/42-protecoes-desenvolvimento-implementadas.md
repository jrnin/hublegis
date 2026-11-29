# 42 — Proteções de desenvolvimento implementadas

## Escopo

Sprint 0.2R.2, no mesmo projeto da Câmara Municipal de Urânia, sem microsserviços ou funcionalidades de Emendas Impositivas. Alterações locais, não publicadas e não ativadas por reinício nesta etapa.

## Configuração segura por padrão

- `APP_RUNTIME_MODE`: `development` (padrão seguro) ou `production`; qualquer outro valor falha.
- Produção exige conjuntamente modo explícito `production`, `NODE_ENV=production` e `REPLIT_DEPLOYMENT=1`. Uma execução production sem configuração explícita falha, não troca silenciosamente para mocks.
- Desenvolvimento exige `DEV_DATABASE_NAME` e compara o host de `DATABASE_URL` com `PGHOST` runtime-managed (ou `DEV_DATABASE_HOST` explicitamente definido). Sem correspondência, o módulo de banco falha antes de construir o cliente. São identificadores, não credenciais.
- Na inicialização dev, uma consulta somente de leitura compara ainda `current_database()` com o nome esperado antes de registrar rotas.
- Na validação inicial 0.2R2, nenhum valor de configuração foi criado/alterado. A ativação posterior 0.2R3 configurou somente `APP_RUNTIME_MODE=development` e `DEV_DATABASE_NAME=heliumdb` no escopo Development (registrado em `45`). Nome/host configurados são uma allowlist de confiança do operador, não prova criptográfica de propriedade do recurso.

O marcador `REPLIT_DEPLOYMENT=1` está documentado pelo Replit como exclusivo da execução publicada: [Replit App Configuration](https://docs.replit.com/features/project-setup/configuration). A consulta à documentação não substitui a validação do runtime.

## Storage

Os quatro adaptadores R2 usam configuração sintética e transporte em memória no desenvolvimento. Não instanciam o conector Cloudflare nesse caminho. Caminhos com bucket real são rejeitados; o transporte simulado nunca tenta um fallback remoto.

App Storage usa cliente interceptado: somente o bucket sintético `development-simulated` é aceito. Arquivos, metadados/ACLs e streams ficam em memória. URLs de upload são capacidades aleatórias de uso único, com cinco minutos de validade, para uma rota local exclusiva de desenvolvimento. A geração não chama o sidecar de storage.

Limites: 100 MB agregados em memória; 1.000 capacidades pendentes; corpo de upload local até 20 MB, além dos limites preexistentes de cada módulo. Não há persistência após reinício. Arquivos produtivos legados não serão lidos pelo mock. Não copiar arquivos reais para simular.

As interfaces dos adaptadores foram preservadas; a UI completa de upload ainda não foi exercitada.

## Sessões

Removido o primeiro `app.use(session(...))` de `registerRoutes`, inclusive o segredo fixo de fallback. `setupAuth` passa a ser o único proprietário do middleware.

Em desenvolvimento: `MemoryStore` exclusivo do processo, chave aleatória gerada em memória, cookie `urania.dev.sid`, host-only, HttpOnly e SameSite=Lax. Não lê a chave de produção nem armazena sessões no banco produtivo. Sessões dev expiram/perdem-se no reinício.

Em produção: configuração PostgreSQL existente em `getSession`, cookie `connect.sid`, Secure, secret obrigatório sem fallback. **Risco importante:** anteriormente o primeiro middleware podia prevalecer sobre o store PostgreSQL. A consolidação pode exigir novo login e tornar efetivo o store de banco. A validação real de login e do store produtivo está BLOCKED e exige autorização específica antes de publicação.

## Inicialização e manutenção

Retiradas chamadas automáticas de criação de usuário root, importação de formulário, correção de datas e sequências. Retiradas migrations/seeds da montagem de rotas de notícias, menus, pop-ups, licitações, usuários, exercícios de eventos e opções de atividades/documentos.

Helpers legados não chamados permanecem como referência; não foram convertidos em novos comandos de seed. Executá-los novamente exige revisão explícita, não habilitação automática na inicialização.

`drizzle.config.ts` agora exige ambiente Development, `ALLOW_DEV_SCHEMA_CHANGES=explicit` e correspondência dos identificadores de conexão. Não foi executado `db:push`. O comando somente deverá ser autorizado após comprovação independente da allowlist; não usar essas flags para contornar o bloqueio atual.

O script legado de cópia de dados para produção foi bloqueado antes da operação. Não foi executado. Isso não cria um novo mecanismo de migration produtiva.

## E-mails e tarefas automáticas

`sendEmail` simula aceite sem transmitir conteúdo nem registrar destinatários. `ResendContractDelivery` retorna identificadores `simulated-*`; consultas de IDs reais são recusadas em dev. O scheduler de avisos não é iniciado em desenvolvimento. Não há conector Resend instanciado no caminho simulado.

Monitoramento externo é inicializado somente no modo produtivo validado. OIDC existente foi preservado; autenticação não é usada como teste de isolamento nesta etapa.

## Arquivos de implementação

- `server/environment/policy.ts`
- `server/environment/memoryStorage.ts`
- `server/environment/simulatedUploads.ts`
- `server/environment/protections.test.ts`
- `server/db.ts`
- `server/index.ts`
- `server/routes.ts`
- `server/replitAuth.ts`
- `server/objectStorage.ts`
- `server/sendgrid.ts`
- `server/documents/r2Files.ts`
- `server/news/r2Files.ts`
- `server/news/routes.ts`
- `server/bulkRecords/r2Files.ts`
- `server/procurement/r2Files.ts`
- `server/procurement/notices.ts`
- `server/procurement/routes.ts`
- `server/siteMenus/routes.ts`
- `server/sitePopups/routes.ts`
- `drizzle.config.ts`
- `scripts/migrate-to-production.ts`

Relatórios: documentos `42`, `43` e `44`. Não foram alterados schemas, tabelas, dados, configurações externas ou módulos de Emendas.
