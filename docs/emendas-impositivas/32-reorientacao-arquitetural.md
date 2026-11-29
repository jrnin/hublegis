# 32 — Reorientação arquitetural — Sprint 0.2R

**Decisão atual do responsável:** integrar o módulo ao projeto existente da Câmara de Urânia como monólito modular. Esta orientação substitui, para o trabalho futuro, a recomendação de serviço separado dos documentos `15` e `20` e a sugestão de criar outro projeto Replit registrada em `23`; esses documentos permanecem preservados como histórico. As evidências de recursos compartilhados em `23` continuam válidas e precisam ser resolvidas **dentro do mesmo projeto Replit**, separando os recursos de desenvolvimento dos de produção. A decisão não comprova isolamento nem autoriza alterações funcionais nesta execução.

## Resultado da revisão estática

| Área | Compatibilidade observada | Limite/bloqueio |
|---|---|---|
| Stack | React, Node.js/TypeScript, Express, PostgreSQL, Neon HTTP e Drizzle já constam no projeto. | Compatibilidade de pacote/versão não equivale a compatibilidade de identidade, dados ou produção. |
| Organização modular | Há domínios separados em `server/procurement`, `server/documents`, `server/news`, `server/users` e `server/ouvidoriaEsic`. | O registro HTTP ainda converge em `server/routes.ts`; a inicialização e várias rotas legadas são centrais. |
| Interface | React/Vite e páginas administrativas existentes permitem um módulo isolado em subárvore própria. | Nenhum componente ou menu foi alterado nesta sprint. |
| Schemas | Drizzle é usado e `drizzle.config.ts` aponta para `shared/schema.ts`. | Schema por domínio deverá ser exportado/integrado de modo compatível; ainda não validado por build. |
| Autenticação | Replit OIDC e sessão Express/PostgreSQL estão configurados; `isAuthenticated`, `requireAuth` e `requireAdmin` existem. | `requireAuth` aceita fluxo OIDC ou sessão local; `requireAdmin` verifica sessão e papel global `admin`. Não há prova de contexto institucional por requisição. |
| Usuários | `users.id` é `varchar`; há um campo global `role` com valores gerais e campos pessoais. | Não equivale a vínculo temporal e papéis múltiplos por Câmara/Prefeitura. Evitar novo cadastro de pessoa/credencial sem necessidade. |
| Banco/migrations | Drizzle e SQL manual coexistem; migrations estão em `migrations/`. | Destino do banco de desenvolvimento não foi comprovado como exclusivo. `db:push` é um comando de escrita e não foi executado. |
| Arquivos | Replit Object Storage e R2 são utilizados por domínios existentes. | O relatório `23` registra configuração shared e bucket `camaraurania`; não está isolado para testes do novo módulo. |
| Auditoria | Existe `ouvidoria_audit_events`, usado pelo domínio Ouvidoria. | É específico daquele domínio; não prova auditoria global/append-only para Emendas. Não será reutilizado ou alterado sem análise. |

## Arquitetura modular proposta

```text
client/src/pages/admin/emendas/      UI administrativa isolada
server/emendas/
  domain/                             regras e modelos de domínio
  application/                        casos de uso
  infrastructure/                     repositórios e auditoria
  authorization/                      contexto organizacional e policies
  integration/                        contratos internos/outbox/inbox
  http/                               rotas e validações
shared/emendas/                       schemas e tipos específicos
tests/emendas/                        unit, integration e security
```

As rotas deverão ser registradas no agregador HTTP existente somente em implementação autorizada. O schema Drizzle do módulo deverá ser incluído no caminho de configuração existente de forma explícita e revisada. A proposta não modifica `server/routes.ts`, `shared/schema.ts`, autenticação, menu ou qualquer arquivo de aplicação nesta Sprint 0.2R.

## Modelo de integração Câmara–Prefeitura

- A mesma instalação abriga a Câmara e a Prefeitura como organizações separadas; município é contexto territorial e **não** sinônimo de organização ou tenant.
- Identidade autenticada pode apontar para um usuário existente, mas autorização exige membership ativo e contexto explícito da organização.
- A Câmara registra atos legislativos; a Prefeitura registra análise e fatos executivos dentro das competências aprovadas.
- Compartilhamento de leitura é allowlist e propósito explícito; não concede edição cruzada.
- API interna e eventos mantêm origem, ator institucional, versão, correlação, idempotência e classificação. Nenhuma integração real é criada nesta análise.

## Decisão de compatibilidade

O monólito é **arquiteturalmente compatível como lugar para um módulo separado**, por compartilhar stack e já ter exemplos de módulos de domínio. A compatibilidade operacional e de segurança permanece **BLOCKED**: banco, storage, sessões e integrações de desenvolvimento não estão comprovadamente isolados; autorização institucional não existe como capacidade demonstrada. Essa é uma proposta de encaixe no código, não autorização para executá-lo.

**Gate obrigatório:** aplicar a estratégia de isolamento de `34` e comprovar ambiente de desenvolvimento não produtivo antes de migrations, testes com escrita ou implementação. Se o isolamento não for viável, a Sprint permanece documental; a decisão atual de produto não é licença para operar no banco/storage compartilhados.
