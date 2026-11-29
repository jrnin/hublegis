# 73 — B3-B.2: integração isolada de identidade sintética

## Escopo realizado

Criado `server/emendas/tests/syntheticIdentityAdapter.ts`, usado exclusivamente pelos testes. Ele junta fixtures sintéticas em memória com o avaliador RBAC puro da Emendas e exige a seleção explícita de um contexto. Não é exportado pelo servidor, não é ligado a middleware/rotas e não pode ser ativado por HTTP ou configuração de Production.

As fixtures contêm usuário, município, Câmara e Prefeitura fictícios, memberships ativos/inativos/expirados, papéis conceituais e recursos de organizações diferentes. A policy do teste é explícita e efêmera: não configura grants operacionais da aplicação.

## Cobertura do adaptador

| Cenário | Resultado |
|---|---|
| Identidade sintética autenticada + membership selecionado + regra explícita | ALLOWED |
| Identidade ausente ou contexto não selecionado | Deny |
| Membership inexistente, suspenso ou expirado | Deny |
| Município divergente no contexto | Deny |
| Organização divergente do membership | Deny |
| Recurso de outra organização/município | Deny |
| Ação sem regra no papel selecionado | Deny |
| Usuário com vínculos na Câmara e Prefeitura | Só o vínculo/contexto selecionado é avaliado; regras não se combinam |
| Ausência de imports de aplicação, banco, OIDC, HTTP externo ou storage | Confirmada por teste estático do adapter |

O adaptador não autentica usuários nem representa uma implementação de login. Não altera o avaliador RBAC nem a matriz institucional ainda pendente.

## Isolamento da execução

O teste de cookie sobe um app Express somente no loopback/porta efêmera do processo de teste, com segredo sintético fixo de teste e `MemoryStore`. Um login de fixture cria sessão efêmera; o endpoint de teste chama o mesmo helper de invalidação/limpeza usado pelo logout por e-mail; a sessão antiga passa a receber 401. Sem conexão ao servidor, banco, OIDC, e-mail, storage ou serviço externo.

Não foram executados login, callback, discovery ou logout do OIDC real. Os testes não importam `server/replitAuth.ts` nem `server/routes.ts` para executar seus callbacks. O callback OIDC permaneceu sem alteração.
