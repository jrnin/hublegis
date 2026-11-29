# 79 — B3-B.3A: preparação OIDC

## Resultado

**Preparação documental concluída. Homologação real: BLOCKED.** Nenhum issuer/client exclusivo foi confirmado ou ativado. O callback e a configuração da aplicação não foram alterados.

## Inventário de configuração

Inspeção de arquivos locais, nomes de variáveis do processo de Development e metadados do gerenciador de configuração. Nenhum valor de secret foi lido ou exibido.

| Item | Evidência atual | Situação para homologação isolada |
|---|---|---|
| Modo | `.replit` define `APP_RUNTIME_MODE=development`; a política rejeita combinações contraditórias com publicação | PASS estático; não equivale a isolamento OIDC ou de banco |
| Issuer | `server/replitAuth.ts` lê `ISSUER_URL` ou usa `https://replit.com/oidc`; não há override de Development nas configurações inspecionadas | BLOCKED: issuer exclusivo não confirmado |
| Client | Discovery e logout usam `REPL_ID`; não há seletor implementado para client de homologação | BLOCKED: client dedicado não confirmado |
| Credencial do client | O código atual não fornece client secret explicitamente ao discovery; os nomes candidatos de configuração não constituem configuração implementada | BLOCKED: método de autenticação/PKCE e registro do client dependem do provedor escolhido |
| Redirect | Estratégias são criadas para `REPLIT_DOMAINS`, com `https://<domínio>/api/callback`; login/callback selecionam estratégia por `req.hostname` | BLOCKED: falta confirmar URI exato e registro exclusivo no client de teste |
| Identidade | Não foi criada conta nem confirmado par issuer/subject autorizado para login | BLOCKED |
| Sessão Development | `MemoryStore`, segredo aleatório por processo, `saveUninitialized=false` | PASS estático; não foi criada sessão |
| Cookie | `urania.dev.sid` em Development; `connect.sid` fora dele; host-only, HttpOnly e SameSite=Lax; Secure=false no modo Development atual | PASS para separação nominal; atributos HTTPS devem ser avaliados antes do fluxo real |
| Usuários | Callback chama o repositório persistente `storage.upsertUser` | FAIL para um ensaio sem gravação de usuários |
| Banco | Nome configurado `heliumdb`; código compara host/nome da conexão em Development e consulta `current_database()` no startup normal | BLOCKED para confirmação efetiva nesta etapa: nenhuma conexão/query foi executada pela inspeção |
| Segredo de sessão | Existência confirmada apenas como metadado; Development usa o segredo efêmero, não esse valor | Não demonstra isolamento do client |

`REPL_ID`, `REPLIT_DOMAINS` e `REPLIT_DEV_DOMAIN` aparecem por nome no processo local. Seus valores não são evidência de client separado nem de redirect registrado. Nenhuma variável foi definida, removida ou alterada. O host efetivo de banco não foi validado; `DEV_DATABASE_HOST` não está explicitamente definido nos arquivos de configuração inspecionados e o código também admite `PGHOST` como fallback.

## Callback atual — análise, sem execução

1. `registerRoutes()` aguarda `setupAuth()`, que chama discovery OIDC já na inicialização. Iniciar o aplicativo normal não é uma pré-verificação offline.
2. Após autenticação pelo Passport, `verify` copia claims, access token, refresh token e expiração para o objeto serializado na sessão.
3. Em seguida chama `storage.upsertUser` com `sub`, e-mail, nome derivado de `first_name`/`last_name` ou e-mail e URL de imagem do perfil.
4. O repositório procura o ID: insere se ausente ou atualiza o registro existente. Na criação, marca `emailVerified=true` sem uma checagem explícita de `email_verified` nesse adapter.
5. O callback não contém allowlist de identidade sintética nem um repositório de usuários de teste. O `sub` é usado como ID sem namespace local explícito de issuer, exigindo evitar colisões quando se propõe outro provedor.
6. O schema declarado tem defaults `role=councilor` e `isActive=true`, omitidos pelo callback. Isso é um risco de privilégios legados; os defaults físicos não foram consultados. Não há criação direta de vínculos/grants de Emendas nesse código.
7. O Passport serializa o objeto de usuário, incluindo tokens, na sessão. Em Development ela é em memória; fora dele o store usa PostgreSQL via `DATABASE_URL`, tabela `sessions`.
8. O callback não envia e-mail diretamente. Isso não autoriza carregar outros módulos/serviços no futuro ensaio.

### Erros, rejeições e logout

- Ausência de `REPLIT_DOMAINS` gera erro de inicialização. Falha de discovery também pode impedir o startup.
- A validação protocolar é delegada à biblioteca/estratégia OIDC; não foi exercitada nesta etapa. Falhas de autenticação redirecionam para `/api/login`.
- Falhas de persistência não têm tratamento sanitizado local no `verify`. `createUser` registra o objeto de erro, e o handler global pode responder com a mensagem do erro. O teste de logs anterior não prova a segurança de toda essa cadeia.
- `isAuthenticated` exige autenticação e expiração; sem refresh token redireciona para login e, com refresh, pode chamar o provedor. Falha de refresh também redireciona.
- `/api/logout` OIDC chama `req.logout` e redireciona ao end-session do provedor. Não há ali `session.destroy` nem limpeza explícita do cookie. O teste anterior de logout por e-mail não homologa esse caminho.
- Não existe bloqueio Development no callback de usuários. Executá-lo fora de Development seleciona a persistência de sessão/usuário do ambiente; não deve ser usado como ensaio.

## Limites operacionais e ressalva de escopo

Não foram iniciados/reiniciados workflows, feitos requests ao aplicativo, discovery/login/refresh/logout OIDC, comandos de banco, cadastros, e-mails, migrations ou deploys. O workflow principal já estava em execução; não se atesta ausência de efeitos anteriores ou independentes dele. O startup normal contém uma leitura de banco e discovery OIDC, razão para não acioná-lo como teste.

**Ressalva:** a verificação incluiu metadados de existência de nomes de secrets/configuração no escopo Production. Essa consulta excedeu o necessário para a autorização Development-only. Nenhum valor de secret, runtime, endpoint ou banco produtivo foi acessado. Não foram feitas novas consultas nesse escopo após identificar o excesso.

## Verificação executada

Onze asserções estáticas, executadas com Node lendo somente arquivos de fonte: issuer/client, redirect, efeitos do startup, upsert, defaults legados, stores de sessão, cookie/política de ambiente, guarda de destino, logout OIDC, ausência de chamadas diretas de e-mail/grants e serialização/refresh.

**11/11 passaram como inventário do comportamento existente, não como aprovação de segurança do fluxo real.** O script não importou a aplicação, não leu valores de ambiente e não abriu rede/banco/sessões. Os 39 testes da B3-B.2.1 permanecem a última execução de regressão, não foram reexecutados nem contados como novos. Nenhum TypeScript foi alterado; a linha de base anterior de 362 diagnósticos não foi reavaliada.
