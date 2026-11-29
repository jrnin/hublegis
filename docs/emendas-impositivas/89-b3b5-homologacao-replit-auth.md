# 89 — B3-B.5: homologação Replit Auth

## Execução

**Não executada. Login permanece BLOCKED.** A correção local de autorização foi aplicada após aprovação, mas nenhuma conta Replit dedicada foi identificada/autorizada.

O callback agora recusa identidade não vinculada a usuário local ativo e verificado, e não cria/atualiza usuários. Em Development, também exige que o e-mail corresponda à variável `DEV_REPLIT_AUTH_ALLOWED_EMAIL`. `requireAuth` valida a conta local em cada solicitação; `requireAdmin` exige role de administrador; votação individual exige role de vereador. O endpoint de registro público retorna 403. A claim OIDC `email_verified=true` e o ciclo real de sessão ainda não foram testados.

## Ações operacionais feitas

- Leitura somente-leitura do alvo Development: `current_database()` = `heliumdb`.
- Inspeção do callback, persistência, middlewares, papel e cookie apenas por fonte.
- Verificação da URL de callback derivada do host atual de Development.
- Correção local do callback, middleware, perfil de autorização de voto, rotas de gestão de pesquisa e cadastro público.
- Allowlist Development de e-mail único adicionada como requisito; o valor não foi consultado nem configurado pelo agente.
- Execução de 24 testes isolados/estáticos de identidade provisionada, allowlist, conta ativa, role administrativa, voto, logs, cookie em memória e adapter sintético.
- Inspeção estática de simulações de e-mail, armazenamento e avisos externos.

## Ações não feitas

- Login, discovery iniciada pelo agente, callback ou sessão OIDC de teste.
- Criação/atualização/exclusão de qualquer usuário.
- Escrita em banco, vínculo, grant, migration ou seed.
- Acesso a Production, segredo ou dado de Production.
- Reinício do workflow, reinício de ambiente publicado, deploy/publish ou mudança de callback.

O `setupAuth()` normal executa discovery durante o startup. Como o workflow Development já estava ativo, não é possível assegurar que a inicialização anterior não tenha feito essa consulta de discovery. O agente não reiniciou o workflow nem fez uma solicitação a `/api/login`.

## Testes e limitações

- **24 testes aprovados**, incluindo verificações estáticas e regras em memória para identidade pré-provisionada, allowlist Development, conta ativa, role administrativa, voto, logs, cookie e adapter sintético.
- Os testes não exercitaram `openid-client`/Passport, issuer, audience, state, nonce, token assinado, callback completo, persistência OIDC ou logout OIDC.
- O teste de logout executado cobre logout por e-mail; a rota `/api/logout` OIDC não destrói explicitamente sessão/cookie. Não afirmar invalidação OIDC.
- `npm run check` continua falhando por erros TypeScript existentes em arquivos fora dos trechos de autenticação alterados; a execução não apontou diagnósticos nos módulos novos de política/identidade nem nos trechos de rotas modificados.

## Pré-requisito para retomar

1. Identificar a conta Replit dedicada por canal seguro e confirmar que ela corresponde a um usuário local previamente autorizado, ativo e com e-mail verificado.
2. Configurar `DEV_REPLIT_AUTH_ALLOWED_EMAIL` pelo fluxo de Secrets com o e-mail dessa conta. Não colocar o valor no código, em documentação ou no chat.
3. Confirmar o claim `email_verified=true` e aprovar expressamente um login OIDC no Development. Não enviar senha, token ou código no chat.
4. Repetir o preflight e pedir confirmação final antes de qualquer login. Nenhuma escrita de usuário é necessária pelo callback corrigido.

Sem esses passos, não usar uma conta de teste. O cadastro público está bloqueado; nenhum fluxo de convite novo foi criado nesta correção. Limpeza/exclusão posterior também requer autorização expressa.
