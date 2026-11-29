# 35 — Plano de RBAC institucional

**Status:** política proposta; sem middleware, tabelas ou permissões implementados.
**Objetivo:** compartilhar informação autorizada entre Câmara e Prefeitura sem conceder automaticamente edição entre Poderes.

## Identidade e vínculo

- Reutilizar a identidade autenticada já existente somente após normalizar os dois caminhos observados (Replit OIDC e sessão local) em um actor validado.
- Reaproveitar `users` como identidade local se a instituição aprovar; guardar no novo módulo somente a referência ao `users.id` e atributos mínimos do vínculo. Não duplicar senha, e-mail, CPF ou sessão.
- Criar membership explícito entre identidade e organização, com estado, `valid_from`, `valid_to`, concessor e motivo; revogar imediatamente em cada autorização.
- Município, Câmara e Prefeitura são entidades separadas. Organização ativa é selecionada/confirmada no servidor e sempre validada contra membership.
- Uma pessoa com mais de um vínculo alterna contexto; permissões não se somam implicitamente e cada requisição registra o contexto efetivo.

## Modelo conceitual

| Entidade proposta | Responsabilidade | Regras mínimas |
|---|---|---|
| Municipality | Ente territorial, exercício e referência normativa. | Não é role, usuário nem sinônimo automático de tenant. |
| Organization | Câmara, Prefeitura ou outra organização autorizada do município. | Tipo e identidade única; estado ativo. |
| Institutional membership | Vínculo temporal `user_id`–organization. | FK ao usuário existente; status ativo; revogação e histórico. |
| Role | Agrupamento de tarefas dentro de uma organização. | Sem privilégio global implícito; role por vínculo. |
| Permission | Ação atômica sobre recurso. | `organization.read/manage`, `membership.read/manage`, `audit.read`, `integration.event.read/publish`; deny-by-default. |
| Role permission | Associação controlada entre role e permission. | Concedida por administrador autorizado, versionada e auditada. |
| Membership role | Papel efetivo do usuário naquele vínculo e período. | Escopo e validade obrigatórios; conflito de funções verificado. |

São conceitos de projeto, não tabelas existentes ou criadas.

## Papéis iniciais para a fundação

- `platform_admin`: manutenção técnica limitada, sem leitura do negócio por padrão.
- `legislative_admin`: administra memberships e configuração da Câmara; não altera ato executivo.
- `executive_admin`: administra memberships e configuração da Prefeitura; não edita autoria/deliberação legislativa.
- `legislative_operator`: opera apenas ações legislativas delegadas.
- `executive_operator`: opera tarefas executivas atribuídas.
- `auditor_readonly`: consulta autorizada, sem mutação ou exclusão.

São papéis candidatos para aprovação institucional, não atribuição automática a `users.role`. Não criar conta de usuário real nesta fase.

## Enforcement backend

1. Middleware resolve `actorId` de fonte autenticada e carrega estado de usuário/membership.
2. Policy API recebe a ação, resource, organização, município, estado e relações associadas; resposta é deny-by-default.
3. Contexto vem de vínculo validado e recurso no banco; `organization_id` do corpo/query nunca autoriza.
4. Cada repository filtra e valida organization/municipality em todas as relações e mutações.
5. IDs de outra organização produzem resposta uniforme sem revelar existência.
6. Jobs, outbox, downloads, relatórios e logs revalidam escopo, sem confiar no contexto originalmente enfileirado.
7. Admin e exceção de suporte exigem escopo próprio e evento de auditoria.
8. Testes sintéticos incluem dois municípios e Câmara/Prefeitura em cada um: acesso cruzado, IDOR, múltiplos vínculos, revogação, escalada, associação trocada e privilégio negado.

## Compatibilidade e bloqueios

`requireAuth` aceita sessão OIDC ou sessão local com `userId`; `requireAdmin` confere `role === "admin"` em nível de usuário. Nenhum deles por si só implementa membership por organização ou permissão por recurso. A fundação deve introduzir uma policy própria de módulo, sem modificar os middlewares globais até haver autorização, ambiente de teste isolado e plano de compatibilidade.

**Gate:** definir owner de identidade de usuários executivos, política de convites, ciclo de vida, MFA, conta inativa e suporte. Obter aprovação formal das duas organizações e validar todos os cenários de acesso em ambiente isolado antes de dados reais.
