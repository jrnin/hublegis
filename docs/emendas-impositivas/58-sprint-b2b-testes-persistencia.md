# 58 — Sprint B2-B: testes

> **Continuidade B2-B.3: PASS.** Auditoria prévia, 36 testes offline, 88 cenários transacionais e concorrência real aprovados exclusivamente em heliumdb. Rollback confirmado, ator ausente, 17 tabelas vazias, catálogo inalterado e zero novos diagnósticos TypeScript. Nenhuma migration reaplicada; B3 não iniciada. Ver [relatório final 63](63-sprint-b2b3-homologacao-final.md). O conteúdo abaixo preserva os resultados históricos anteriores.

## Executados

| Verificação | Resultado |
|---|---|
| Domínio B1 | 10 testes aprovados |
| Metadados/schema/SQL B2-A | 10 testes estáticos aprovados |
| Plano de testes B2-B, sem banco | 8 testes aprovados; inclui regressões de FK específica, destino obrigatório e runner manual de concorrência |
| Proteções de desenvolvimento | 6 testes aprovados |
| TypeScript global | 362 diagnósticos legados; zero novos e zero removidos |

Os **34 testes offline** foram executados com ambiente isolado, sem credenciais, storage remoto, OIDC ou envio real. Os testes estáticos não executaram SQL. A checagem TypeScript isolada do teste de plano e do runner de concorrência também passou.

## Primeira tentativa de persistência — FAIL, histórico

A estrutura já havia sido aplicada e validada no catálogo. A transação de fixtures começou com guard do banco e SAVEPOINT; o primeiro INSERT falhou:

```text
column "isActive" of relation "users" does not exist
```

O schema estático sugere esse nome, mas a inspeção posterior confirmou a coluna física `is_active boolean NOT NULL` no Development. Não foi alterada a tabela legada. A tentativa foi interrompida imediatamente, sem repetição.

| Evidência | Resultado |
|---|---|
| Plano executado | SHA-256 `99285a6eace7287f36c8c320a9bcef4b54612bdf77d6c752e01640688ef6d513` |
| Ator sintético criado | Não; falha antes de inserir |
| Linhas nas 17 tabelas após a falha | Zero, confirmado em leitura |
| Casos negativos de persistência preparados | 88, nenhum alcançado |
| FKs/CHECKs por DML | Não comprovados |
| Precisão monetária/timezone pelo driver | Não comprovados |
| UPDATE/DELETE em históricos | Não executados; seis triggers habilitados não constituem prova de enforcement |
| Concorrência real e deduplicação transacional | Não executadas |

## Retomada autorizada — FAIL na assertion, sem reaplicar DDL

Após autorização expressa, o plano com `is_active` foi executado novamente, precedido de verificação de todas as colunas e campos obrigatórios das fixtures no catálogo. A nova tentativa tem SHA-256 `0289a68c8f3424d27ad43a7c2f73915911f9b09877cdb9e46f133b6378772943`.

As fixtures foram inseridas dentro da transação de teste, que avançou até as assertions de integridade. A rejeição de referência inválida para município de organização retornou SQLSTATE `23503`, conforme esperado, mas a comparação do nome da constraint falhou:

| Campo | Valor |
|---|---|
| Nome lógico no snapshot | `emendas_organizations_municipality_id_emendas_municipalities_id_fk` |
| Nome real no catálogo/erro | `emendas_organizations_municipality_id_emendas_municipalities_id` |
| Comprimento lógico / limite confirmado | 66 / 63 caracteres ASCII |

Não é evidência de FK defeituosa: a regra rejeitou a linha inválida. É uma falha do harness ao supor que o nome lógico completo seria preservado. Não foi gerado o resultado final da suite; portanto **não declarar os 88 casos aprovados**.

Foram interrompidas as escritas imediatamente. Leituras posteriores confirmaram: ator sintético ausente, 17 tabelas vazias e catálogo sem mudanças desde a aplicação. As evidências estão em `generated-artifacts/emendas-b2b/resumed-persistence-test.sql`, `resumed-persistence-failure.txt` e `constraint-catalog.json`.

## Próxima correção — somente preparada offline

Todas as 29 assinaturas de FK foram comparadas com o catálogo e conferem; existe um único nome truncado. O gerador agora normaliza os nomes ASCII ao limite confirmado, verifica colisões e exige `max_identifier_length=63` antes de inserir fixtures. Um teste offline de regressão cobre a divergência.

O novo plano preparado tem SHA-256 `d9bb406e4dc8680440ed1388e9cd6594ffff1a5e74c652d4e9ff149e612e592b`, em `generated-artifacts/emendas-b2b/next-persistence-test.sql`. **Não foi executado no banco.**

A nova retomada requer liberação; manter ROLLBACK e **não reaplicar DDL**. Precisão financeira via driver, proteção UPDATE/DELETE dos históricos, concorrência real e deduplicação completa continuam sem homologação. Não declarar isolamento operacional: RBAC, OIDC e sessões permanecem fora do escopo.

## Execução B2-B.2 — FAIL; nova parada obrigatória

A continuidade foi expressamente autorizada pelo anexo B2-B.2. Foram revalidados modo, conexão, tabelas vazias, fixtures positivas e catálogo; 81 expectativas de constraint física foram comparadas ao catálogo, sem aceitar FK genérica.

O plano executado, SHA-256 `880760e34b0e8c9b6d12a4c802f87a93f24c61f59b3d94e4e295c416937a168d`, avançou até `scope:other-existing-municipality`, caso 82/88. O dado de teste atribuiu NULL a `destination_organization_id`, apesar de essa coluna ser NOT NULL. Resultado: **esperado `23503` / `em_event_source_fk`; obtido `23502` / constraint vazia**. A assertion rejeitou corretamente o erro diferente; a suite foi interrompida.

Os casos anteriores foram percorridos, mas o bloco DO abortou antes de emitir o recibo agregado e as assertions positivas finais. Não declarar a suite consolidada aprovada nem inventar uma lista de resultados individuais. Os seis casos UPDATE/DELETE dos históricos não foram alcançados.

O preflight de concorrência, **somente leitura**, comprovou duas sessões independentes com transações simultâneas em READ COMMITTED. O modo com escritas concorrentes não foi executado, por causa da parada da suite principal. Concorrência permanece BLOCKED; o PASS do arquivo de preflight não é aprovação dos conflitos concorrentes.

O rollback foi confirmado por leitura: ator ausente e 17 tabelas vazias. Catálogo sem mudanças. A nova correção do cenário utiliza destino sintético válido no município B e mantém a FK de origem como alvo; um guard offline impede mutações NULL em colunas obrigatórias. Essa correção não foi reexecutada no banco. Evidências e matriz completa: relatório 62.
