# 56 — Sprint B2-B: revisão SQL

> **Continuidade B2-B.3: PASS.** Auditoria prévia, 36 testes offline, 88 cenários transacionais e concorrência real aprovados exclusivamente em heliumdb. Rollback confirmado, ator ausente, 17 tabelas vazias, catálogo inalterado e zero novos diagnósticos TypeScript. Nenhuma migration reaplicada; B3 não iniciada. Ver [relatório final 63](63-sprint-b2b3-homologacao-final.md). O conteúdo abaixo preserva os resultados históricos anteriores.

**Revisão: PASS. Estrutura aplicada em Development. Homologação B2-B.2: BLOCKED por dado inválido no teste territorial, sem mudança estrutural. Ver relatório 62.**

## Pacote revisado

Foram lidos os schemas, o SQL de fundação, o suplemento de históricos e o journal local. O snapshot completo foi processado pelos testes estáticos, confrontando tabelas, colunas, tipos, nulabilidade, FKs, CHECKs, UNIQUEs e índices com o schema e o SQL.

| Artefato | SHA-256 |
|---|---|
| `0000_emendas_foundation_review.sql` | `36269e1a68ad4fd9678be2fde8e695dca2dba06f6dd7f252e1144e4de7b6524c` |
| `history-guards.review.sql` | `394cda714e442876e560ccde75a00388a0d6d34b29ff0cf191467c7f3cd6eba6` |
| `meta/0000_snapshot.json` | `c7dc3ab34d06abf50a6075a425ca6d3a514a5ca14f530486cfc282cadf91e33c` |
| `meta/_journal.json` | `299d5f2c2263878af50414907e05e97f9b815a5583f80eb74f7fd24e0a6399b1` |

O pacote contém 17 tabelas propostas, 29 FKs, 24 índices explícitos, 33 CHECKs e as constraints de PK/UNIQUE. Os índices implícitos de PK/UNIQUE não estão incluídos nos 24. O suplemento propõe uma função PL/pgSQL e seis triggers em três tabelas novas.

## Operações e dependências

- O SQL gerado contém somente CREATE TABLE, ADD CONSTRAINT nas novas tabelas e CREATE INDEX. Não contém escrita de dados, DROP, RENAME, alteração de colunas legadas ou mudanças em sequências.
- Todas as FKs são restritivas. Os alvos compostos são PK/UNIQUE válidos; as tabelas/constraints de unicidade são criadas antes das FKs.
- O suplemento apenas rejeita UPDATE/DELETE/TRUNCATE dos históricos. Não executa essas operações; não usa SECURITY DEFINER nem altera grants. Seus triggers explícitos têm como alvo somente novas tabelas `emendas_*`.
- O pacote pode ser encapsulado em uma única transação PostgreSQL; não contém CREATE INDEX CONCURRENTLY nem comandos que exijam execução fora de transação.
- Não foram encontrados conflitos de nomes `emendas_*`/`em_*` nem da função de históricos no catálogo Development consultado. Não há ledger de migrations identificado por nome nas tabelas do alvo consultado; isso não reconcilia nem autoriza alterar o journal legado.

## Exceção de escopo identificada antes de escrever e posteriormente autorizada

Três FKs apontam para `public.users(id)`: membership, auditoria e revisão de emenda. A tabela/PK/tipo e o privilégio REFERENCES foram confirmados por metadados, sem leitura de usuários.

Embora não haja `ALTER TABLE users` explícito, ao criar essas FKs o PostgreSQL também cria triggers internos de integridade na tabela referenciada. Portanto, não seria correto prometer que nenhum objeto associado a uma tabela legada seria acrescentado.

Além disso, testes positivos completos de membership, auditoria e revisões precisam de um `users.id` existente. Não é permitido usar identidade real. Inserir um usuário sintético em `users`, mesmo com ROLLBACK, ultrapassa a autorização restrita às 17 tabelas novas. Não foram usados usuários reais, criadas contas ou relaxadas FKs.

O usuário autorizou explicitamente:

1. Os objetos internos de integridade gerados automaticamente pelas três FKs em `public.users`, sem alterações de linhas ou colunas.
2. Um registro de usuário estritamente sintético, inativo, sem e-mail/senha/login, somente dentro de transação de teste encerrada com ROLLBACK; sem OIDC ou sessões.

Não foram removidas FKs, desabilitados triggers ou adaptada a autenticação. Foram criados os seis triggers internos esperados em `users`; nenhum registro real foi usado. A primeira fixture falhou antes de inserir o usuário sintético, por divergência de coluna (`"isActive"` versus o nome físico `is_active`).

Após esse erro inesperado, não houve nova tentativa de escrita. A correção do teste foi preparada apenas em arquivo, sem alterar a tabela legada. O recibo de aplicação e o bloqueio de homologação constam em 57–60.

## Retomada posteriormente autorizada — sem reaplicar SQL

O usuário autorizou nova execução somente dos testes corrigidos. Antes dela, todas as colunas fornecidas e campos obrigatórios das 18 instruções de fixtures foram conferidos com `information_schema.columns`, incluindo `users.is_active`; o destino e as proteções foram revalidados.

A execução avançou às assertions de FK e foi interrompida por divergência de identificador: o snapshot conserva um nome de 66 caracteres, mas `max_identifier_length=63` no PostgreSQL. A referência inválida foi corretamente rejeitada com SQLSTATE `23503`; a comparação literal do nome falhou.

Uma conferência posterior somente de leitura comparou as assinaturas reais das 29 FKs (tabelas, colunas locais e referenciadas) com o snapshot: todas compatíveis. Foi encontrado somente esse nome truncado. Nenhuma constraint foi renomeada ou alterada.

A assertion foi corrigida offline para usar o limite confirmado, com guard do limite e verificação de colisão de nomes. Essa nova correção **não foi executada no banco**. O estado global permanece BLOCKED; não declarar a suite de persistência aprovada.

## Atualização B2-B.2

A correção de nomes foi exercitada em nova tentativa autorizada, sem reaplicar migrations. Antes da execução, foram conferidas 81 expectativas de constraint física nos 88 casos planejados e todas as colunas obrigatórias das fixtures positivas. Não foi aceito SQLSTATE genérico.

O cenário territorial adicional foi ajustado para isolar a FK de origem, mas usou incorretamente NULL no destino obrigatório. A rejeição obtida foi `23502`, diferente de `23503`, e a suite parou. Trata-se de erro de construção do teste, não de alteração ou defeito demonstrado da FK. Nenhum schema, constraint, snapshot ou migration foi modificado.

A correção posterior preserva um destino sintético válido do município testado e mantém apenas a origem incompatível. Foi preparada somente offline, com regressão e guard contra NULL em coluna obrigatória. Não houve nova execução no banco após essa falha.
