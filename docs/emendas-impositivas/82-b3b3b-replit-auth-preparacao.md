# 82 — B3-B.3B: preparação operacional do Replit Auth

## Arquitetura confirmada

- A aplicação usa `openid-client` com a estratégia Passport de Replit Auth.
- O código descobre o issuer definido por `ISSUER_URL` ou usa `https://replit.com/oidc`; o client ID passado ao discovery/logout é o runtime `REPL_ID`.
- As estratégias são criadas para cada domínio listado em `REPLIT_DOMAINS`; callback `https://<domínio>/api/callback`.
- O handler é instalado no bootstrap normal. `setupAuth()` chama `client.discovery()` antes de registrar as rotas. Não existe opção offline/mock configurada no callback atual.
- A documentação oficial do [Replit Auth](https://docs.replit.com/features/auth-and-identity/authentication) diz que usuários entram com contas Replit existentes e que Replit Auth não oferece ambientes Development/Production separados nem contas independentes. A separação de tenant indicada para Clerk é de Clerk Auth, não deste projeto.
- Não há issuer/client de homologação separado confirmado. Não foi configurado outro provider. A identidade que usar Replit Auth é uma conta real do Replit.

## Banco Development e caminho de escrita

Consulta `SELECT current_database()` somente no escopo Replit Development retornou **`heliumdb`**. Nenhuma consulta foi feita em Production.

No código, `server/db.ts` cria o singleton a partir de `DATABASE_URL` e executa `assertDatabaseConnection`. Em Development, a guarda compara host com `DEV_DATABASE_HOST` (ou `PGHOST`) e nome com `DEV_DATABASE_NAME`. O bootstrap consulta `current_database()` pela mesma conexão e exige igualdade com `DEV_DATABASE_NAME`. A configuração `.replit` define `APP_RUNTIME_MODE=development` e `DEV_DATABASE_NAME=heliumdb`.

`setupAuth` mantém sessões em `MemoryStore` em Development e usa o helper comum de cookies: `urania.dev.sid` no modo Development, diferente do cookie de fora desse modo. Isso isola sessões da aplicação; não isola identidades no serviço Replit Auth.

O callback chama `storage.upsertUser` depois da verificação do Passport. Esse storage importa o singleton `db`; tanto criação como atualização passam pelo mesmo `DATABASE_URL` protegido acima. A sessão em memória, portanto, **não impede escrita de usuário em `heliumdb`**.

### Production

Production não foi consultada. O requisito de que Production use `neondb` fica **não verificado**, conforme a restrição desta sprint. Não afirmar nem comparar destinos por inferência.

## Identidade e privilégios

Não foi escolhido/provisionado um usuário de teste; nenhum login ou cadastro foi realizado. Um eventual usuário dedicado precisaria ser uma identidade Replit real, autorizada pelo responsável, e não ganharia isolamento de issuer/tenant.

O callback usa `sub` como ID de usuário, atualiza/inclui e-mail/nome/avatar e marca novos usuários como `emailVerified=true` pelo storage. O schema declarado tem defaults legados `role=councilor` e `isActive=true`; o callback não fornece role nem possui allowlist de identidade. Mesmo sem criar vínculo de Emendas diretamente, isso impede afirmar ausência de privilégios na aplicação inteira. A homologação real fica bloqueada até a autorização e uma forma segura de controlar/evitar persistência e privilégios.

## Testes isolados e limites

- 36 testes existentes de cookies de sessão em memória, auditoria de logs, adapter sintético de autorização e domínio: **36 passaram, 0 falharam**.
- 13 asserções estáticas sobre wiring atual, destino único de escrita, cookies, stores, callback e logout: **13 passaram**.
- Os testes não importam o bootstrap do app nem chamam OIDC, DB ou e-mail. Não simulam uma resposta criptograficamente válida do Replit, nem exercitam o callback Passport.
- A validação de issuer/audience/state/nonce é delegada à estratégia `openid-client` configurada com discovery; não foi exercitada por esses testes. Não foi criada fixture token assinada ou provider local.
- O teste prévio de logout cobre o fluxo de e-mail, não `/api/logout` OIDC. Este endpoint chama `req.logout` e redireciona ao end-session; não demonstra destruição da sessão/cookie.

Sem alteração em código de autenticação, callback, migrations, dados, usuários, configurações, provider ou banco.
