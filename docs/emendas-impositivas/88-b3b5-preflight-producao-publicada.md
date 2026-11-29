# 88 — B3-B.5: preflight controlado

## Escopo e resultado

Preflight executado sem login, sem gravação de usuário e sem abrir Production. Após autorização expressa, foi aplicada uma correção local no callback e nas proteções de acesso. O risco de criação automática foi removido no código atual; a homologação OIDC real continua **BLOCKED** porque nenhuma conta Replit dedicada foi identificada/autorizada.

## Itens verificados

| Verificação | Estado | Evidência |
|---|---|---|
| Workflow ativo em Development | PASS | Workflow ativo é `Start application`; `.replit` usa `npm run dev`; `dev` define `NODE_ENV=development`; `APP_RUNTIME_MODE=development` em `[userenv.development]`; contexto local não é deployment |
| Banco Development | PASS | Uma consulta somente-leitura a `current_database()` em Development retornou `heliumdb` |
| Callback só aceita identidade provisionada | PASS estático | Exige `sub`, `email_verified=true`, e-mail permitido pela allowlist Development e usuário local existente, ativo e com e-mail verificado; não cria nem atualiza usuário |
| Middleware de rotas protegidas | PASS estático | Recarrega o usuário local por ID e exige conta ativa; falha fechada sem `localUserId` |
| Ações restritas por perfil | PASS estático | Administração exige role `admin`; votar/remover voto individual exige role `councilor`; gestão de pesquisas usa `requireAdmin` |
| Registro público | PASS estático | `POST /api/register` retorna 403; não cria usuário nem atribui role padrão |
| Conexão a Production | PASS no escopo desta inspeção | Nenhuma consulta ou conexão a Production foi iniciada. A guarda do runtime local exige o modo Development e identifica o destino por host/nome |
| Callback efetivamente construído | PASS | Estratégia usa `https://${domain}/api/callback` para `REPLIT_DOMAINS`. O domínio Development atual corresponde ao `REPLIT_DEV_DOMAIN`; URI observado: `https://3fcb7398-68d9-415e-8678-a2b2426744df-00-2wc2i0sszqy46.kirk.replit.dev/api/callback` |
| Cookie de Development | PASS | `urania.dev.sid`; distinto do cookie fora de Development |
| Logs sem token | PASS estático, não end-to-end | Os testes de segurança de logs passaram; nenhum login foi feito |
| Integrações externas simuladas | PARTIAL | E-mail, R2/storage e envio de avisos contratuais usam caminhos simulados em Development. O `setupAuth()` normal chama `client.discovery()` no startup; o workflow já estava rodando e pode ter feito discovery. Não foi reiniciado nem acessado `/api/login` |
| Endpoint de autenticação sintética no código atual | PASS estático | Busca nas rotas/runtime não encontrou endpoint de bypass ou login sintético. Não foi inspecionada a build Production |
| Diferenças recentes de publicação relevantes para Development | PASS limitado | A publicação mais recente falhou antes de promover e não substituiu o build publicado anterior. O valor Production `APP_RUNTIME_MODE=production` foi configurado após essa falha sob autorização prévia; `[userenv.development]` permanece `development`. Nenhuma alteração de código ocorreu nesta sprint |

Production permanece fora do escopo: não foram consultados segredos, dados, ambiente ou versão servida. O valor de banco Production não foi inferido nem confirmado. A publicação de modo Production não foi iniciada.

## Identidade e vínculo local

Nenhuma conta Replit dedicada foi indicada/autorizada. O código local agora:

- só mapeia e-mail Replit verificado a um usuário local já provisionado e ativo, cujo e-mail também esteja verificado;
- não chama `upsertUser`/`createUser` no callback nem concede a role padrão `councilor`;
- valida novamente a conta local ativa em rotas protegidas e exige o perfil correspondente em operações de administrador e votação;
- desativa o cadastro público legado, que criava usuários com role padrão.

O vínculo atual do login é pelo e-mail Replit verificado; o `sub` do provedor não é persistido em uma tabela de identidades. Em Development, também é exigida a variável secreta `DEV_REPLIT_AUTH_ALLOWED_EMAIL`, comparada exatamente (sem diferenciar maiúsculas/minúsculas); o agente não consultou nem definiu seu valor. Nenhuma migration foi autorizada. A claim `email_verified=true` ainda precisa ser observada numa homologação real antes de declarar compatibilidade do provedor. Por isso, login permanece bloqueado até conta dedicada e autorização específica.

## Correção local aplicada após autorização

- O callback rejeita identidade sem usuário local existente, ativo e verificado.
- Em Development, o callback também rejeita o e-mail que não corresponder à allowlist singular `DEV_REPLIT_AUTH_ALLOWED_EMAIL`.
- `requireAuth`/`requireAdmin` verificam o registro local e o perfil em cada solicitação protegida.
- Voto individual é restrito a vereador ativo; gestão de pesquisas é restrita a administrador.
- Cadastro público foi desativado, sem fluxo alternativo de criação ou gravação de usuário.
- 24 testes sintéticos/estáticos passaram; não fizeram chamada OIDC, conexão/escrita em banco ou envio externo.

Não houve login, alteração de conta, consulta ao banco nesta etapa, mudança de segredo, migration, restart ou publish. A sessão ativa de Development não foi reiniciada porque o startup normal executa OIDC discovery.
