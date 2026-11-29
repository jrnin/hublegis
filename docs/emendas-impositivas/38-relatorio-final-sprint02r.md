# 38 — Relatório final da Sprint 0.2R

**Produto:** HabitaLegis
**Instalação:** Câmara Municipal de Urânia/SP
**Arquitetura reorientada:** monólito modular no projeto existente
**Status:** **BLOCKED**
**Escopo executado:** análise estática e documentação; nenhuma implementação.

## 1. Decisão arquitetural

O responsável descartou o projeto Replit independente e definiu que o módulo deverá integrar o projeto existente da Câmara como monólito modular. Esta decisão substitui, para o futuro, a recomendação de serviço separado constante nos documentos `15` e `20` e a sugestão de outro projeto Replit registrada em `23`; os relatórios anteriores foram preservados como histórico. As evidências de recursos compartilhados em `23` continuam válidas, mas devem ser resolvidas com recursos de desenvolvimento isolados **dentro deste mesmo projeto**. A decisão não remove a exigência de isolamento da Sprint 0.2R nem autoriza alterar o sistema existente enquanto essa condição não for aprovada.

O projeto possui React, Node.js/Express, TypeScript, PostgreSQL/Neon e Drizzle, além de exemplos de domínios em pastas próprias. Rotas e inicialização também têm pontos centrais de integração. O desenho em `32` e `33` descreve como manter as entidades, services, repositories, autorização, auditoria e rotas do módulo em fronteira lógica própria.

## 2. Compatibilidade técnica versus operacional

- **Compatibilidade estática de stack e padrões modulares:** observada.
- **Compatibilidade de identidade:** possível em teoria reutilizando o usuário existente, mas OIDC e sessão local têm caminhos distintos.
- **RBAC institucional:** não existe demonstrado hoje; o campo `users.role` é global, e `requireAdmin` verifica papel `admin`, não memberships por instituição.
- **Schema/migrations:** Drizzle aponta para `shared/schema.ts`; SQL manual e migrations Drizzle coexistem, portanto precisa reconciliar a estratégia antes de adicionar DDL.
- **Auditoria:** a trilha localizada pertence à Ouvidoria; não comprova auditoria global de Emendas.
- **Compatibilidade operacional segura:** não comprovada; sem build/teste de integração, porque o ambiente não foi certificado.

## 3. Resultado da Fase A — ambiente

Fase A permanece **BLOCKED**, conforme `23`. `NODE_ENV=development` e o preview `.replit.dev` não provam separação. A aplicação usa `DATABASE_URL` para Neon e sessão PostgreSQL; o `.replit` aponta para bucket R2 compartilhado `camaraurania` e configura Object Storage. Segredos, destino do DB, sessões independentes e conectores sandbox não foram verificados.

Conforme a regra da Sprint, esta incerteza impede qualquer Fase B. Para destravar, o responsável pelo ambiente deve fornecer evidência administrativa de PostgreSQL de desenvolvimento exclusivo, storage isolado/simulado, segredos e sessões próprias, conectores desativados/simulado, e allowlist de comandos. Não foram lidos valores de segredos nem acessados serviços.

## 4. Fundação, entidades, RBAC, auditoria, integrações e migrations

`33`–`36` são planos, não arquitetura implementada:

- **Entidades planejadas:** município, organizações, memberships, roles, permissions, role-permissions, membership-roles, audit events, integration event outbox/inbox.
- **RBAC:** policy própria por ação/recurso/organização, deny-by-default e revogação de membership; sem alteração nos middlewares existentes.
- **Isolamento:** organização e município em toda autorização e repositório, com provas futuras contra IDOR/acesso cruzado.
- **Auditoria:** eventos planejados append-only em nível de aplicação; não alegada imutabilidade absoluta ou garantida pelo banco.
- **Contratos:** nenhuma conexão real com Câmara, Prefeitura, ERP ou Audesp; sem publicação de eventos.
- **Migrations:** apenas plano aditivo. Nenhuma tabela ou migration foi criada/executada; `db:push` não foi chamado.

## 5. Matriz de aceite

Em `37`: **8 PASS, 0 FAIL e 2 BLOCKED**. Os PASS são decisões e documentos concluídos nesta análise; não equivalem a implementação. Os bloqueios são compatibilidade operacional integrada testável e comprovação de ambiente isolado. O status da sprint é **BLOCKED**.

## 6. Riscos e próximos critérios

1. Banco/Storage/segredos de desenvolvimento podem estar compartilhados com produção.
2. Sessões OIDC e sessões próprias não possuem segregação institucional já demonstrada.
3. Papel global `admin` não é suficiente para funções da Câmara e Prefeitura.
4. Registro de rotas e configuração Drizzle centrais exigem integração cuidadosa para evitar regressão.
5. Não há evidência de audit bus global nem integração Audesp homologada.
6. Migration aplicada sem destino confirmado pode alterar schema não isolado.

**Recomendação:** não iniciar a implementação da fundação nem a Sprint 1. Primeiro comprovar e aprovar isolamento de desenvolvimento e revisar scripts. Depois da aprovação da Fase A, solicitar autorização expressa específica para a Fase B dentro do mesmo projeto. A decisão de integração não autoriza dados reais, teste com escrita, deploy ou alteração de módulos existentes.

## 7. Confirmação de escopo

- Nenhum módulo existente foi alterado.
- Nenhuma tabela, endpoint, componente, middleware, migration ou seed foi criado/alterado.
- Nenhum teste, build, typecheck ou comando com efeitos foi executado.
- Nenhum banco, storage, segredo ou serviço externo foi acessado.
- Nenhuma integração real foi ativada.
- Nenhum deploy foi realizado.
- Nenhuma funcionalidade operacional de Emendas ou item da Sprint 1 foi iniciado.
- Foram criados somente os sete documentos Markdown `32`–`38` dentro de `docs/emendas-impositivas/`.
