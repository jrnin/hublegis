# 49 — Homologação de identidade em Development

## Resultado

**BLOCKED — não existe mecanismo de identidade sintética/OIDC local pronto e comprovadamente isolado.**

Não houve login, criação de identidade, escrita de usuário, alteração de configuração, migração, seed, reinício, publicação ou deploy nesta Sprint. Nenhuma credencial foi lida ou exibida e nenhum provedor de identidade foi chamado.

## OIDC e identidade sintética

### Evidências de código

- A autenticação Replit usa `openid-client/passport` e faz discovery de `ISSUER_URL`, com fallback para `https://replit.com/oidc`.
- `setupAuth` registra estratégia por hostname e callback com URL pública HTTPS (`/api/callback`); logout também constrói a URL de encerramento do issuer.
- O callback OIDC executa `upsertUser(tokens.claims())`, que chama `storage.upsertUser` e grava/atualiza o usuário em PostgreSQL.
- Não há, entre os arquivos/testes pesquisados, issuer OIDC local de teste, estratégia fake já existente, ou fixture de autenticação sintética integrada a esse callback.
- `ISSUER_URL` ser configurável, por si só, não isola uma identidade: faltam implementação e allowlist do issuer local, protocolo/callback testável, identidade de teste aprovada, e controle explícito para impedir ativação em Production.

### Decisão de segurança

Não apontei o issuer para um serviço improvisado, não invoquei o Replit OIDC e não criei rota que simule login. Um bypass de autenticação não comprovaria o fluxo OIDC, e um callback sem identidade aprovada poderia gravar usuário no banco. Isso atende à restrição de não criar identidade no provedor externo sem autorização específica e de não criar bypass acessível em produção.

| Teste solicitado | Resultado |
|---|---|
| Login com identidade sintética | **BLOCKED** — falta mecanismo local e identidade aprovada |
| Criação/persistência de sessão via login | **BLOCKED** — não houve autenticação; sessão em memória já foi validada estaticamente, não por login |
| Persistência entre requisições de uma sessão autenticada | **BLOCKED** |
| Logout/revogação após OIDC | **BLOCKED** — callback/end-session dependem do issuer e não foram chamados |
| Rejeição de acesso não autenticado | **BLOCKED** nesta homologação HTTP autenticada; não foi adicionado endpoint de teste |
| Ausência de acesso ao ambiente produtivo | **PASS quanto às ações desta Sprint** — sem login, connection ao banco, escrita, publicação ou chamada a OIDC |

A evidência prévia da Sprint 0.2R.4 sobre as sessões em Development limita-se à configuração `MemoryStore`, segredo aleatório por processo e cookie próprio; não constitui prova de login, persistência em fluxo HTTP ou revogação.

## Fronteira mínima para futura Fase B

O desenho de `33`, `35` e `36` permite separar trabalho técnico puramente local de identidade persistida. Os itens abaixo são **candidatos de escopo, não tarefas iniciadas nem autorizadas por este relatório**.

### Candidatos que não dependem de autenticação operacional

Podem ser considerados para autorização independente, sem expor rotas ou persistir dados:

- Contratos de tipos, erros e validações puras do domínio em módulos novos e isolados.
- Regras determinísticas sem dependência de identidade, banco ou provedor externo, desde que baseadas em regras legais/institucionais previamente aprovadas.
- Testes unitários com fixtures sintéticas em memória, sem IDs ou documentos de cidadãos, sem rede e sem efeitos de escrita.
- Interfaces/adapters abstratos e documentação de fronteiras, sem habilitar implementação, upload, notificação ou endpoint público.

Nenhum desses itens foi criado ou implementado. Valores percentuais, prazos, critérios de distribuição e fluxos institucionais não devem ser inferidos nem codificados sem validação normativa e autorização de produto.

### Componentes que dependem de identidade/autorização

- Normalizar o ator autenticado entre OIDC e sessão local.
- Associar usuário existente a organização/membership e validar estado, vigência, revogação e contexto ativo.
- Política de autorização por organização/recurso, `deny-by-default`, resolução de roles/permissões e proteção contra acesso cruzado.
- Rotas administrativas, operações de negócio, autoria e auditoria de ator real.
- Homologação de convite/entrada da Prefeitura e segregação de Câmara/Prefeitura.

Continuam BLOCKED até existir fluxo de identidade autorizado e testes de segurança em ambiente controlado. Os middlewares globais existentes não substituem o RBAC institucional proposto.

### Componentes que exigem migration

Pelo plano `36`, o modelo institucional e a auditoria exigirão avaliar tabelas específicas, ainda não criadas: municipality, organization, membership, roles, permissions, associações role/permission, auditoria, outbox/inbox e suas constraints/índices.

Também podem exigir migration quaisquer relações de emenda, exercício, orçamento, eventos e estado do processo. Criá-las requer schema aprovado, sequência/journal reconciliado, migration aditiva revisada, destino Development descartável comprovado e autorização expressa. Nenhuma migration, seed ou tabela foi criada/executada aqui.

### Integrações externas

- **OIDC:** fora de homologação enquanto não existir issuer sintético local comprovado; não usar o issuer externo para criar conta de teste.
- **Notificações/e-mail:** somente adapter fake nesta fase; provedores reais exigem escopo e autorização separados.
- **Documentos/storage:** fora da fundação mínima; usar mock sem fallback para R2/App Storage compartilhado.
- **ERP/contabilidade/Audesp e publicação pública:** fora da Fase B mínima; sandbox, contratos, owners e aprovações próprias são pré-requisitos.

## Recomendação

Não iniciar a Fase B automaticamente. Uma autorização futura pode delimitar somente componentes sem identidade, tabela, integração ou endpoint: tipos/contratos e regras puras aprovadas com testes sintéticos. Para iniciar a fundação com acesso institucional, primeiro aprovar uma estratégia de identidade de teste que não use conta real nem altere Production; migrations e integrações permanecem etapas separadas.

**Arquivos de código/configuração modificados:** nenhum.
**Arquivos criados nesta Sprint:** somente `docs/emendas-impositivas/49-homologacao-identidade-development.md`.
**Fase B:** não iniciada; aguardar autorização expressa.
