# 70 — B3-B.1: diagnóstico estático de OIDC, sessões e autenticação

**Escopo concluído apenas por inspeção de código/configuração. Nenhum login foi executado, nenhum ambiente externo foi consultado e nenhum arquivo de autenticação ou configuração foi alterado.**

## Componentes encontrados

| Área | Implementação observada no código |
|---|---|
| Provedor / protocolo | OIDC por `openid-client` e sua Strategy Passport. O issuer usado é `ISSUER_URL`, com fallback para `https://replit.com/oidc`. Não foi verificado qual issuer está efetivamente configurado no runtime. |
| Client | `REPL_ID` é passado como client ID para discovery e logout. Seu valor e o registro no provedor não foram consultados. |
| Domínios/callback | `REPLIT_DOMAINS` é obrigatório na carga do módulo. Uma Strategy é registrada por domínio, com callback `https://<domínio>/api/callback`. Não foram verificados os valores, o cadastro de redirect URI nem a posse/isolamento dos domínios. |
| Login OIDC | `GET /api/login` aciona Passport com `prompt=login consent` e escopos `openid email profile offline_access`. |
| Callback | `GET /api/callback` conclui Passport, redireciona para `/` ou retorna ao login em falha. O `verify` atualiza dados de sessão e chama `storage.upsertUser` com `sub`, e-mail, nome e imagem. Portanto, callback OIDC pode gravar/atualizar `users`; não deve ser executado para homologação sem fixture e rollback/isolamento aprovados. |
| Sessão Passport | `express-session`, Passport initialize/session, `serializeUser` e `deserializeUser`. O objeto serializado inclui os dados montados pelo fluxo OIDC; a sessão contém claims e access/refresh tokens em memória. |
| Sessão em modo Development | `simulated()` seleciona `MemoryStore`, segredo aleatório por processo e cookie `urania.dev.sid`, `httpOnly`, `sameSite=lax`, sem `secure`. Reinício invalida sessões e o cookie não fornece a proteção `Secure` do modo produtivo. |
| Sessão fora de Development | Store `connect-pg-simple` no `DATABASE_URL`, tabela `sessions`, cookie `connect.sid`, `secure` e exigência de `SESSION_SECRET`. Nenhuma conexão ou valor de produção foi consultado. |
| Renovação OIDC | Middleware `isAuthenticated` verifica `expires_at` e pode usar refresh-token grant quando expira; falha redireciona ao login. Não foi invocado. |
| Logout OIDC | `GET /api/logout` chama Passport logout e monta end-session URL do issuer, incluindo redirect para o hostname da requisição. Não foi invocado nem teve redirect testado. |
| Login/sessão por e-mail | Há também `POST /api/login/email`, usando usuário por e-mail/senha e gravando `userId` na sessão. É uma via de autenticação distinta, não um fluxo OIDC. Não foi executada. |
| Rota de identidade atual | `/api/auth/user` reconhece `req.user` do Passport e, na ausência de usuário local, pode criar usuário a partir do e-mail. Também lê `userId` da sessão local. É outro caminho com escrita, a ser isolado antes de qualquer teste de integração. |
| Middleware geral | `requireAuth` permite rotas públicas, depois aceita Passport ou `req.session.userId`. Há middlewares/proteções auxiliares em `server/middlewares.ts`. Exemplos de mocks em testes de outros módulos são próprios daqueles testes; não constituem um provedor OIDC de homologação reutilizável. |

## Riscos/limitações que bloqueiam teste operacional sem preparação

1. **Possível exposição de tokens em logs:** o callback coloca `access_token` e `refresh_token` no objeto de usuário serializado. Rotas/middleware autenticados registram o objeto `req.user` completo em logs. Não foram lidos logs; não se afirma que algum token tenha sido exposto. Ainda assim, antes de autenticação sintética real, essa instrumentação deve ser revisada por autorização separada, sem imprimir valores sensíveis.
2. **Logout do login por e-mail:** `POST /api/auth/logout` destrói a sessão e limpa `connect.sid`; o modo Development configura `urania.dev.sid`. O ID de sessão destruído deixa de ser válido no store, mas o cookie de desenvolvimento não corresponde ao nome limpo nesse endpoint. A semântica do logout não foi testada.
3. **Escritas no callback e na consulta da identidade:** não se pode alegar teste sem impacto em banco se o OIDC for acionado; o callback faz upsert e `/api/auth/user` pode criar conta.
4. **Configuração efetiva não comprovada:** `.replit` contém `APP_RUNTIME_MODE=development` e o identificador do banco Development, mas não revela configuração/runtime efetivos de `ISSUER_URL`, `REPL_ID` ou `REPLIT_DOMAINS`. Nenhuma credencial foi lida. O cadastro do client, redirects, issuer efetivo e isolamento da conta do provedor continuam desconhecidos.
5. **Sem simulador/injeção OIDC pronto neste módulo:** não foi encontrado um mecanismo de teste que substitua o callback/provider mantendo as rotas de autenticação reais. Não se deve habilitar um modo de autenticação controlado por parâmetro de requisição.

## Limite da inspeção

Arquivos consultados: `server/replitAuth.ts`, trechos relacionados de `server/routes.ts` e `server/middlewares.ts`, `server/environment/policy.ts`, `server/db.ts`, `server/index.ts`, `.replit` e dependências declaradas. Nenhuma URL foi consultada; não houve discovery OIDC, leitura de variáveis secretas, login, consulta/escrita no banco, restart ou deploy. O diagnóstico descreve código, não confirma qual configuração está ativa fora do trecho versionado.
