# 36 — Plano de migrations do módulo integrado

**Status:** plano somente; nenhuma migration foi criada ou executada.
**Banco futuro:** PostgreSQL já usado pelo monólito somente se o alvo de produção for aprovado e as migrations forem revisadas; desenvolvimento deve usar database/branch exclusivo e comprovado. A evidência atual continua no relatório `23`.

## Princípios

- Aditivas: novas tabelas e índices específicos de Emendas; sem renomear, excluir ou modificar colunas/tabelas legadas.
- Prefixo recomendado para tabelas (`emendas_...`) ou schema PostgreSQL próprio, decisão após confirmar convenções e permissões. Não usar schema próprio sem validar search path, drizzle-kit e SQL manual.
- Toda tabela institucional leva `municipality_id` e `organization_id` quando aplicável; FK e consultas verificam escopo consistente.
- Vínculo ao usuário existente somente por FK apropriada ao tipo `varchar` de `users.id`; não duplicar contas ou autenticação.
- UUIDs de domínio, unique/check constraints e índices apoiam isolamento; constraint isoladamente não substitui autorização backend.
- Sem dados reais, seeds ou default de norma local. Fixtures apenas em banco de teste descartável, separadas da migration.
- Migrations futuras devem possuir rollback documentado quando reversível; não apagar evidência consolidada. Expand/contract para evolução compatível.
- Não usar `db:push` como substituto de revisão e migration versionada.

## Sequência proposta para fundação (futura, não executar agora)

1. Confirmar ambiente/banco de desenvolvimento exclusivo e Fase A PASS.
2. Conferir journal Drizzle, migrations SQL manuais, schema atual e sequência aplicada no alvo de teste sem consultar produção.
3. Definir prefixo/schema, owners e papéis de banco; revisar DDL e rollback por engenharia/segurança.
4. Planejar criação incremental de tabelas: municípios, organizações, memberships, roles, permissions, role_permissions, membership_roles, audit_events, integration_event_outbox e integration_event_inbox.
5. Criar constraints de escopo, unique keys e índices; validar queries por organização; impedir dados cross-municipality.
6. Incluir schemas Drizzle no caminho configurado: `drizzle.config.ts` aponta atualmente para `shared/schema.ts`. A forma de exportar/incluir módulos deve ser decidida sem gerar drift.
7. Revisar migration e SQL gerado; aplicar primeiro em banco descartável aprovado; validar catálogo, rollback e testes de isolamento.
8. Só propor migration de produção em etapa futura, com aprovação expressa, backup/rollback, janela e evidência do destino.

## Riscos observados

- Diretório `migrations/` contém SQL manual e snapshots Drizzle; nomes incluem prefixos numéricos repetidos (`0010`) e gaps. A sequência real/estado do alvo precisa ser reconciliada antes de nomear uma migration. Não inferir estado da base a partir de nomes de arquivo.
- `drizzle.config.ts` lê `DATABASE_URL` sem guard de ambiente não produtivo; `db:push` está disponível. Executar antes de provar destino pode afetar schema compartilhado.
- Sessões usam a mesma variável de banco; qualquer migration sobre sessões ou users fica fora do escopo do módulo.
- Registro do novo schema em `shared/schema.ts` e da rota no agregador exige mudanças em arquivos comuns. Revisão/escopo por arquivo deve ser explicitamente aprovada antes da implementação.

## Ações expressamente proibidas nesta Sprint 0.2R

Não criar tabela nem migration, editar o schema Drizzle, editar configuração, executar `db:push`, seed, SQL, teste com escrita ou consultar produção. A Fase A não foi aprovada; esta sequência é apenas planejamento.
