# 92 — Sprint C1: testes e verificação

## Testes executados

`npx tsx --test server/emendas/application/drafts.test.ts server/emendas/persistence/draftRepository.test.ts`

**Resultado: 9 testes aprovados.**

- 6 testes do serviço com repositório em memória e identidade sintética: criação de rascunho, conversão monetária exata, busca/filtro, edição com controle otimista de versão, histórico append-only, negação sem regra RBAC, validação e escopo institucional.
- 3 testes do adaptador SQL com executor falso: filtros e escopo da consulta, composição atômica das escritas e proteção estática das tabelas de histórico.
- Não foi usada identidade ou informação de pessoa real.

## Verificações adicionais

- TypeScript global executado; o projeto apresenta 363 diagnósticos, todos fora dos novos arquivos C1. A checagem global continua falhando.
- `git diff --check`: PASS.
- Nenhum teste conectou a PostgreSQL, OIDC, serviço externo ou conta real.
- Os testes do adaptador verificam a instrução SQL gerada, mas não substituem uma execução PostgreSQL isolada. Essa execução não foi realizada.

## Não executado

Sem persistência transacional de teste, migração, seed, rota HTTP, escrita no banco Development, login, reinício de workflow ou deploy.

