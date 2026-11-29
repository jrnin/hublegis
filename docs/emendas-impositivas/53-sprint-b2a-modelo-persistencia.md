# 53 — Sprint B2-A: modelo de persistência

**Status:** schema e SQL preparados para revisão estática. **Nada aplicado.**

## Diagnóstico estático do legado

- O projeto utiliza Drizzle PostgreSQL, tabelas `snake_case`, índices/constraints nomeados e IDs mistos: `users.id` é `varchar`, documentos/atividades legados usam IDs inteiros e módulos mais recentes usam UUID.
- `shared/schema.ts` agrega domínios; não há um cadastro institucional Câmara–Prefeitura reutilizável com municipality/organization/membership. O novo modelo não transforma usuários em organizações.
- Usuários continuam no cadastro existente: apenas memberships, auditoria e revisões propostas referenciam `public.users(id)` com tipo compatível. Autoria parlamentar possui identidade própria e **não presume que todo parlamentar tenha conta de login**.
- O cadastro `documents` contém arquivo, tipo, exercício/atividade/evento de outros domínios, sem o escopo institucional exigido aqui. Não foi reutilizado nem alterado. O módulo contém somente metadados e vínculos, sem upload.
- A auditoria da Ouvidoria é específica daquele domínio. A nova auditoria é independente e não converte a trilha existente em barramento genérico.
- O diretório de migrations mistura SQL manual, snapshots antigos e numeração duplicada. O journal ativo registra somente a sequência inicial, não todos os arquivos. Nenhum estado real do banco foi inferido desses arquivos.
- O config ativo agora contém proteções de manutenção e de destino, mas aponta para o schema central. Não foi executado nem modificado. Geração contra o snapshot legado poderia incluir diferenças de módulos alheios ao escopo.

## Estrutura e entidades propostas

Os arquivos ficam em `server/emendas/persistence/`, sem exportação pelo schema central, sem conexão ou registro na inicialização.

| Tabela nova | Finalidade / chave e vínculos |
|---|---|
| `emendas_municipalities` | Município UUID e identificação territorial. |
| `emendas_organizations` | Organização UUID, município e tipo Câmara/Executivo/Outro; UNIQUE de escopo. |
| `emendas_memberships` | Vínculo temporal e estado; FK para organização composta e usuário legado. Não implementa login, RBAC ou convites. |
| `emendas_exercises` | Exercício por município; UNIQUE município–ano. |
| `emendas_authors` | Autoria parlamentar, ID opaco compatível com B1, organização e município. |
| `emendas_amendments` | Emenda, organização de origem, exercício, número, estado conceitual, versão e instantes. |
| `emendas_amendment_authors` | Relação N:N, sem autores repetidos por emenda; ambas as pontas no mesmo município. |
| `emendas_beneficiaries` | Beneficiário com titularidade institucional; sem cadastro inicial ou inferência fiscal. |
| `emendas_allocations` | Destinação ligada à emenda e beneficiário, com moeda e unidade monetária explícitas. |
| `emendas_documents` | Metadados, hash, tamanho, classificação e instituição; nenhum binário, bucket ou URL. |
| `emendas_document_references` | Vínculos documento–emenda por FKs compostas, sem referência polimórfica sem validação. |
| `emendas_impediments` | Impedimento com origem institucional, motivo, estado textual e instante. |
| `emendas_reassignments` | Origem/destino de destinações distintas da mesma emenda/município e mesma unidade monetária. |
| `emendas_executions` | Registro de execução ligado a destinação/emenda, com instituição executora explícita. Nenhuma execução real. |
| `emendas_domain_events` | Envelope B1, UUID único para deduplicação, versão de contrato, correlação, classificação e JSON. |
| `emendas_audit_events` | Ação, ator, recurso e contexto institucional. Recurso é referência histórica polimórfica, não FK a tabelas legadas. |
| `emendas_amendment_revisions` | Snapshot JSON versionado por emenda, ator, instante e correlação; UNIQUE emenda–versão. |

## Separação Câmara–Prefeitura

As FKs compostas incluem o município e a organização referenciada. Execução/impedimento/remanejamento podem ter organização responsável diferente da organização de origem da emenda, **sem misturar municípios**. Isso representa colaboração, não autorização para acesso: RBAC, compartilhamento explícito, revogação e proteção contra IDOR continuam pendentes de outra fase. Nenhuma política RLS ou autorização é afirmada como implementada.

UNIQUEs compostas são constraints de tabela, criadas antes das FKs. Todas as FKs usam `ON DELETE RESTRICT / ON UPDATE RESTRICT`; não há cascata destrutiva. Há índices de consulta institucional e das referências, eventos, ator e correlação.

## Compatibilidade e mapeamento B1

- Montantes são `bigint` na menor unidade monetária, com CHECK da faixa inteira segura JavaScript, escala 0–9 e código monetário explícito. Não há `float`, arredondamento ou valor padrão. FKs também preservam moeda/escala nos vínculos de remanejamento/execução.
- `authorIds` é projetado da relação de autoria; `amount` é projetado das três colunas monetárias. Campos opcionais SQL `NULL` precisarão ser omitidos na projeção B1. Os contratos de documento `ownerType/ownerId` são projetados do vínculo: esta preparação cobre dono do tipo **emenda**; outros tipos de vínculo não estão implementados.
- Instantes são `timestamptz`, com modo string. O futuro mapper deverá normalizar o formato retornado pelo PostgreSQL para ISO com fuso e passar pelas validações B1. Os testes de tipos não comprovam formato de retorno de driver.
- Exercícios persistidos usam somente a faixa estrutural de ano 1–9999. O schema B1 de emenda mantém seu intervalo mais estreito (1900–2200); ele **não foi alterado**, não é tratado como norma municipal e precisará de harmonização autorizada antes de uso que exija anos fora dele.
- CHECKs validam forma e estados conceituais; não criam transições jurídicas. Não há percentuais, limites financeiros locais, prazos, normas, seeds, moeda ou classificação padrão.
- A cardinalidade de pelo menos um autor, regras de vigência sobreposta, consistência da versão corrente com snapshots e captura atômica de mudanças precisarão dos casos de uso/transações futuros. O schema não afirma garantir essas regras de agregado sozinho.

## História

Revisões, eventos de domínio e auditoria são append-only no suplemento SQL proposto, que bloqueia UPDATE/DELETE/TRUNCATE. Não há captura automática implementada: uma futura operação precisará inserir snapshot/evento/auditoria na mesma transação da alteração relevante. Privilégios do owner, retenção e acesso a snapshots precisam de revisão antes de aplicar; esta sprint não protege nem modifica tabelas existentes.
