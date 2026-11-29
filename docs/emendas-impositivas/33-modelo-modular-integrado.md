# 33 — Modelo modular integrado

**Natureza:** desenho proposto para o monólito existente; sem código implementado.

## Componentes e fronteiras

| Componente | Responsabilidade | Fronteira |
|---|---|---|
| Interface administrativa | Páginas de configuração, memberships e consultas internas do módulo. | Rota e componentes próprios; não confiar em ocultar ações como controle de acesso. |
| HTTP/API | Parse/validação, autenticação existente, seleção de organização e resposta. | Toda chamada deve montar contexto de usuário e organização no servidor. |
| Autorização | Verificar usuário ativo, membership, papel, permissão, organização, recurso e estado. | Deny-by-default; não usar apenas `user.role` global. |
| Aplicação | Casos de uso com transação e validação de estado. | Não importar rotas legadas nem realizar efeitos externos dentro da transação de auditoria. |
| Domínio | Município, organização, identidade referenciada, vínculo, papel, permissão, auditoria e eventos de integração. | Prefixos/tipos próprios; sem tabelas operacionais de emenda nesta fundação. |
| Repositórios | Consultas Drizzle parametrizadas e com organization scope obrigatório. | Evitar query de domínio sem contexto institucional explícito. |
| Auditoria | Eventos de acesso e ação no módulo, metadados minimizados e correlação. | Nova trilha específica; não modificar auditoria da Ouvidoria. |
| Integração interna | Outbox/inbox versionados, deduplicação e processamento adiado. | Adaptador local/falso apenas; sem publicar em sistemas reais nesta fase. |

## Árvore de diretórios proposta

```text
server/emendas/
  domain/
  application/
  repositories/
  authorization/
  audit/
  integration/
  http/
shared/emendas/
client/src/pages/admin/emendas/
tests/emendas/{unit,integration,security}/
```

Os nomes finais dependem dos padrões locais aprovados. `server/routes.ts` é atualmente um agregador central com vários domínios registrados; em implementação, o registro do novo roteador deve ser pequeno e isolado. As páginas deverão ficar em subárvore própria e receber permissão do backend em cada operação.

## Dependências existentes e limites

- **Identidade:** Replit OIDC e sessão Express existem. O request pode vir de OIDC ou sessão local, conforme `requireAuth`; por isso a resolução de actor precisa ser normalizada antes da autorização do módulo.
- **Usuários:** `users.id` é `varchar`; não duplicar senha/identidade. Um relacionamento futuro com usuário existente exige política para contas inativas, usuários externos e identidade da Prefeitura.
- **RBAC:** middleware administrativo global não é suficiente. Criar policy service próprio ao domínio, não mudar o comportamento dos middlewares existentes.
- **Schema:** Drizzle Kit aponta para `shared/schema.ts`. `shared/emendas/` deve ser explicitamente exportado/incluído por uma alteração futura revisada; não assumir autodiscovery.
- **Auditoria:** Ouvidoria já tem tabela/eventos e testes de append-only daquele domínio; não convertê-los em audit bus comum nesta sprint.
- **Storage:** documentos não pertencem à fundação inicial; anexos ficam fora até storage de desenvolvimento isolado e classificação aprovados.
- **Notificações:** não usar provedores de e-mail ou mensageria existentes até mock/sandbox e aprovação.

## Fluxo de requisição esperado

1. Middleware de autenticação obtém identidade validada sem confiar em IDs enviados pelo cliente.
2. Resolvedor carrega o usuário ativo e memberships vigentes.
3. A organização ativa é verificada contra a associação e ação solicitada.
4. Caso de uso recebe contexto tipado (actor, organization, municipality e correlation ID).
5. Repositório aplica escopo institucional em cada leitura/escrita; relações validam o mesmo escopo.
6. Auditoria registra ação autorizada/negada, sem PII excessiva ou payload sensível.
7. Resposta contém somente campos autorizados; erros não revelam existência de recurso de outra organização.

## Fora do escopo da fundação

Cadastro/tramitação de emendas, anexos, empenhos, pagamentos, prestação, portal público, notifications e integração real contábil/Audesp. O modelo apenas cria separação arquitetural; as capacidades dependem de sprints e aprovações futuras.
