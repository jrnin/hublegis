# 01 — Diagnóstico arquitetural

**Sprint:** 0 — Emendas parlamentares impositivas  
**Inspeção:** estática e não destrutiva do repositório; nenhuma consulta a dados de usuários.  
**Resultado:** arquitetura existente identificada parcialmente; compatibilidade de produto e arquitetura institucional **BLOCKED**.

## Resumo

O repositório inspecionado é uma aplicação web de gestão legislativa/publicação da **Câmara Municipal de Urânia**, com pacote raiz `rest-express`, e não contém referências a “HabitaLegis” ou um módulo de emendas parlamentares. A funcionalidade pretendida abrange, além da Câmara, a Prefeitura e execução de despesas. Portanto, a aplicação atual não comprova a existência de um produto multi-institucional apropriado ao escopo; não se deve presumir que a especificação possa ser implantada nela sem decisão expressa sobre produto, hospedagem e isolamento de instituições.

| Área | Evidência encontrada | Classificação e limite |
|---|---|---|
| Frontend | `client/src`, páginas React em `client/src/pages`, site público em `client/src/public`, Vite e rota principal em `client/src/App.tsx`. | **Comprovado**; não há versão independente chamada HabitaLegis. |
| Dependências | `package.json`: React/React DOM 19.1.1, Express 4.21.2, Drizzle ORM 0.39.1, Drizzle Kit 0.31.4, `@neondatabase/serverless` 0.10.4, TanStack Query 5.83.0, Wouter 3.3.5, Zod 3.24.2; versões declaradas como faixas `^`. | **Comprovado** no manifesto; resolução efetivamente instalada não foi aferida por instalação. |
| Backend | Express inicializado em `server/index.ts`; grande registro de rotas em `server/routes.ts`; domínios mais novos têm pastas próprias em `server/`, por exemplo `procurement`, `ouvidoriaEsic`, `news`, `users`. | **Comprovado**; padrões variam entre código legado centralizado e módulos separados. |
| Dados | PostgreSQL acessado por Neon HTTP em `server/db.ts`; Drizzle usa `shared/schema.ts` e `shared/procurementSchema.ts`; existem adaptadores/validadores para leitura via HTTP, como `selectRows`. | **Comprovado**; nenhuma inspeção de tabelas vivas foi feita. |
| Migrations | SQL em `migrations/`, configuração `drizzle.config.ts` aponta schema para `shared/schema.ts` e saída para `migrations/`; existe baseline Drizzle em `migrations/meta/`. `package.json` contém `db:push`. | **Comprovado**; coexistem SQL manuscrito e geração/push Drizzle. Compatibilidade e ordenação devem ser revisadas; não executado nesta Sprint 0. |
| Login/sessão | `server/replitAuth.ts` configura OIDC Replit e `connect-pg-simple`; `server/routes.ts` instala também middleware de sessão antes de `setupAuth`. Middleware legado `server/middlewares.ts` expõe `requireAuth`/`requireAdmin`. | **Comprovado parcialmente**. Há mais de um caminho de sessão/autorização a mapear e validar antes de adicionar novos perfis institucionais. Nenhuma configuração ou sessão foi alterada. |
| Usuários/perfis | `users` em `shared/schema.ts`: ID textual, e-mail opcional, nome, função com padrão `councilor` e comentário de valores `admin`, `councilor`, `executive`, mandato/legislatura e campos pessoais. Criação administrativa possui regras próprias. | **Comprovado**; não equivale a RBAC multi-institucional. Dados pessoais reais não foram consultados. |
| Tenant/segregação | Busca estática por `tenant`, `tenant_id`, `tenantId`, `organization_id` e `institution_id` em código de domínio não encontrou modelo de tenant. | **Não localizado**. Ausência na busca não prova que não exista mecanismo fora do código inspecionado, mas a especificação não pode depender de isolamento presumido. |
| Câmara e Prefeitura | Há entidades legislativas/mandatos e conteúdo do Poder Legislativo. Nenhuma entidade de instituição/Prefeitura que seja raiz de isolamento de dados foi localizada nas buscas. | Estrutura legislativa **comprovada**; integração institucional Câmara–Prefeitura **não localizada**. |
| Auditoria | `ouvidoria_audit_events` tem eventos, ator, entidade e estado anterior/posterior; endpoints e permissões ficam no domínio Ouvidoria. Contratos guardam versões/termos em seu módulo. | Auditoria **parcial**, localizada por domínio; não se comprovou trilha global, append-only protegida e imutabilidade financeira para todo o sistema. |
| Arquivos | Há código legado de object storage e serviços atuais de Cloudflare R2 em documentos, compras e módulos relacionados; referências estão em `server/documents`, `server/procurement` e `server/objectStorage.ts`. | Armazenamento **parcialmente comprovado**, com mais de um padrão. Retenção/arquivamento público compatível com emendas não foi comprovado. |
| Notificações | `server/sendgrid.ts` envia e-mail pelo conector Resend; notificações da Ouvidoria estão em `server/ouvidoriaEsic/notifications.ts`; demais fluxos usam também mecanismos locais de broadcast. | E-mail **comprovado**; entrega institucional para Câmara, Prefeitura, responsáveis e beneficiários **não localizada**. |
| Integrações | Conectores de plataforma incluem Resend e Cloudflare; pesquisa estática encontrou links e chamadas associadas a serviços existentes, mas não um cliente Audesp ou sistema contábil. | Audesp, contabilidade, protocolo e plataformas de transferências **não localizados** como integração operacional. |
| Testes | Há 37 arquivos `*.test.ts` sob `server`/cliente em amostra de caminho e scripts de testes E2E. Alguns usam PGlite e outros browser/serviços. `package.json` não declara um script genérico `test`. | Existência **comprovada**; nenhuma suíte foi executada nesta Sprint 0. Segurança dos scripts foi considerada insuficientemente uniforme para execução. |
| Deploy e segredos | Há `.replit`, fluxo de desenvolvimento e dependência de variáveis para conexão OIDC/DB/serviços. | **Verificado apenas por leitura**; nada foi consultado ou alterado em segredos ou configuração de deploy. |
| Normas locais | Busca externa localizou no Diário Oficial de Urânia a Emenda à Lei Orgânica nº 002/2026 citada por decreto de regulamentação, e Decreto nº 089/2026. | Evidência pública **parcial**; cópia consolidada/assinada da Emenda, lei orgânica consolidada, Regimento, PPA/LDO/LOA aplicáveis e regra de transição exigem validação formal. |

## Arquitetura relevante observada

```text
client/src (React + Vite + Wouter) ── same-origin HTTP ──> server/index.ts (Express)
                                                         ├── server/routes.ts
                                                         ├── módulos server/<domínio>
                                                         └── PostgreSQL / Neon HTTP
                                                              └── shared/schema.ts
                                                                  shared/procurementSchema.ts
Arquivos: padrões legados de Object Storage + serviços R2 por domínio
Correio: conector Resend
Identidade: OIDC Replit e middleware de sessão/autorização do projeto
```

O diagrama resume dependências presentes no código, não representa um desenho alvo aprovado. O armazenamento do banco é configurado por conexão de ambiente; a Sprint 0 não leu a URL, não consultou dados e não deduziu se dev e produção são distintos.

## Incompatibilidades/bloqueios antes da Sprint 1

1. **Identidade do produto:** confirmar se o HabitaLegis é outro sistema/repositório ou nome novo deste portal de Urânia. Não há evidência suficiente para mudar a identidade, arquitetura ou base de dados do produto.
2. **Mandato institucional:** emendas municipais exigem integração entre Poderes e autorização delimitada; este repositório não mostra tenant, organização executiva ou segregação Câmara–Prefeitura.
3. **Autorização:** três valores de função comentados não satisfazem os 11 papéis e as permissões por instituição/unidade propostos.
4. **Persistência e deploy:** migrations manuais e Drizzle coexistem. Qualquer implementação futura precisa definir um caminho de migration incremental, reversível e testado sem executar `db:push` no ambiente produtivo.
5. **Identidade/sessão:** documentar o fluxo efetivamente ativo antes de encaixar RBAC; não alterar configuração existente por inferência.
6. **Normas locais:** regime de 2027 de Urânia e regras de 2026 são diferentes. Confirmar os instrumentos municipais oficiais e todos os parâmetros por exercício antes de parametrizar.
7. **Audesp:** comprovar leiaute, versão e homologação com contabilidade do Executivo; o módulo não substitui o cadastro/arquivo oficial.

## Segurança da inspeção

Foram usados somente buscas e leituras do código, `package.json`, configuração e fontes web públicas oficiais/identificadas. Não foram iniciados testes, typecheck ou build; não foram executados seeds, migrations, acesso a banco/storage, integração externa com envio, instalação, escrita em funcionalidades, alteração de segredos, reinício de serviço ou deploy. A Sprint 0 criou apenas os documentos Markdown listados no relatório final.
