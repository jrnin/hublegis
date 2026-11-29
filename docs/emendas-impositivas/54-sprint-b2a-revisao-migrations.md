# 54 — Sprint B2-A: revisão das migrations

## Artefatos preparados, NÃO aplicados

1. `server/emendas/persistence/migrations-review/0000_emendas_foundation_review.sql` — gerado offline com Drizzle Kit usando somente os exports do módulo; comentário de revisão acrescentado.
2. `server/emendas/persistence/migrations-review/meta/0000_snapshot.json` e `_journal.json` — histórico **independente de revisão**, não integrado ao journal ativo.
3. `server/emendas/persistence/history-guards.review.sql` — suplemento manual, pois triggers não são representados pelo gerador Drizzle; vem depois da criação das tabelas em uma eventual migration futura.
4. `drizzle.review.config.ts` — configuração isolada sem credenciais, URL ou leitura de ambiente.

Não foi usado `push`, `migrate`, seed, cliente PostgreSQL ou teste de persistência. A geração foi feita com ambiente sem credenciais. Não houve consulta de banco, reinício nem deploy.

## Revisão do SQL

- Cria somente as **17 tabelas `emendas_*` novas**, seus índices, CHECKs, UNIQUEs e FKs.
- Os `ALTER TABLE` gerados apenas adicionam FKs às novas tabelas. Não alteram users, documents, sessões ou outros módulos.
- Há **29 FKs**, todas restritivas. Três apontam para `public.users(id)` existente; as demais são internas ao módulo.
- Não há INSERT, UPDATE, DELETE, DROP, RENAME, TRUNCATE ou CASCADE no SQL gerado. O suplemento menciona UPDATE/DELETE/TRUNCATE somente para **rejeitar** essas operações em três novas tabelas de história.
- Os alvos compostos são PKs/UNIQUEs válidos declarados antes das FKs. Nomes, colunas, tipos e constraints foram comparados ao schema e snapshot.
- UUIDs, instantes, versões, valores monetários e classificação são fornecidos explicitamente. Nenhum default representa legislação local ou cria dados.

## Dependências e riscos antes de qualquer aplicação

| Item | Risco / providência necessária |
|---|---|
| Journal legado divergente | Reconciliar a sequência aplicada de forma autorizada. **Não executar o journal de revisão como se fosse a sequência principal.** O número `0000` é local ao bundle, não uma numeração aprovada para a aplicação. |
| Destino do banco | Não revalidado por conexão nesta sprint exclusivamente estática. Uma futura aplicação exige confirmação atual de Development/Production e autorização expressa; `NODE_ENV` não comprova isolamento. |
| `public.users` | Confirmar existência, tipo, PK e privilégios no alvo autorizado; uma FK nova poderá bloquear exclusão/alteração de IDs de contas com vínculos/históricos. Isso requer aceite de IAM, não altera o login nesta sprint. |
| Schema PostgreSQL | O pacote pressupõe `public`; confirmar `search_path`, ownership e privilégios de criação no alvo descartável autorizado antes de propor execução. |
| Identidade de teste | Homologação OIDC continua bloqueada. Não criar usuários reais ou seeds para contornar o bloqueio. |
| SQL de revisão | Não executado nem validado pelo PostgreSQL. Compatibilidade real, locks, privilégios, constraints e falhas de transação só poderão ser comprovados depois, em alvo descartável autorizado. |
| Triggers manuais | Não fazem parte do snapshot/journal gerado. Precisam integrar a migration versionada final, após as tabelas; aprovar retenção e manutenção sem desabilitar proteção silenciosamente. |
| Ordem e atomicidade | Rebasear o pacote para sequência ativa revisada; prever execução transacional e interrupção se o schema esperado divergir. Não usar `IF NOT EXISTS` para encobrir divergências. |
| Compartilhamento institucional | FKs não substituem RBAC/RLS nem tornam o compartilhamento permitido. Implementar e homologar o controle em fase própria. |
| Mapeamento B1 | Revisar as projeções normalizadas e os limites descritos em 53. Nenhum mapper/repositório foi implementado. |
| Dados sensíveis | Classificação e payloads não autorizam armazenamento irrestrito. Definir minimização, acesso e retenção antes de dados reais. |
| Rollback | Preferir rollback transacional se a primeira aplicação falhar. Após dados reais, não apagar tabelas históricas; preparar evolução corretiva e plano de preservação aprovado. Nenhum script destrutivo de rollback foi entregue. |

**Aplicação das migrations: BLOCKED por escopo e pendências acima.** A aprovação estática B2-A não autoriza executar este pacote, conectar ao banco ou iniciar B2-B.

## Verificações sem banco

Dez testes estáticos novos cobrem isolamento dos exports, metadados das FKs, unicidade e tipos dos alvos, índices de referência, unidades monetárias, contexto institucional, datas, histórico, snapshot, SQL e configuração inativa. Os dez testes B1 permanecem aprovados. Nenhum desses testes usa engine PostgreSQL, banco em memória ou serviços externos.
