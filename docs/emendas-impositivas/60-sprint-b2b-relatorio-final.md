# 60 — Sprint B2-B: relatório final

> **Continuidade B2-B.3: PASS.** Auditoria prévia, 36 testes offline, 88 cenários transacionais e concorrência real aprovados exclusivamente em heliumdb. Rollback confirmado, ator ausente, 17 tabelas vazias, catálogo inalterado e zero novos diagnósticos TypeScript. Nenhuma migration reaplicada; B3 não iniciada. Ver [relatório final 63](63-sprint-b2b3-homologacao-final.md). O conteúdo abaixo preserva os resultados históricos anteriores.

**Resultado global: BLOCKED. Estrutura preservada; B2-B.2 interrompida por dado inválido no cenário territorial. Detalhamento em 62.**

O Development `heliumdb`, o runtime e as proteções foram revalidados. Após a exceção mínima autorizada pelo usuário, foram criadas **17 tabelas, 29 FKs, 24 índices explícitos, 33 CHECKs, 14 UNIQUEs, uma função e seis triggers de históricos**. Também foram criados os seis triggers RI autorizados em `users`. Não houve conexão a `neondb`.

O DDL foi ensaiado com SAVEPOINT/ROLLBACK e o catálogo anterior foi restaurado integralmente antes do COMMIT definitivo de aplicação. Recibo: transação `4338`, `2026-11-06 18:09:19.11638 UTC`. Nenhuma das 1.392 entradas preexistentes de metadados mudou; os novos objetos em tabela legada foram somente os seis triggers RI autorizados. Não foi criado backup integral ou mecanismo de restauração pós-COMMIT.

## Executado e não executado

- Executado: revisão, ensaio e aplicação anteriores do DDL autorizado, validação de catálogo, tentativas expressamente autorizadas de fixtures, consultas de conferência e 34 testes offline aprovados.
- Erro da tentativa inicial: o primeiro INSERT usou `users."isActive"`, mas o nome físico é `users.is_active`. Naquela tentativa, a operação foi interrompida antes de inserir o usuário sintético.
- Conferência posterior: as 17 tabelas estão vazias; o ator sintético está ausente. Não houve escrita de dados legados reais.
- Retomada autorizada: a correção para `is_active` foi conferida no catálogo e executada sem reaplicar migrations. A suite avançou às FKs e parou por comparar um nome de 66 caracteres com o identificador real truncado para 63. A FK rejeitou corretamente a referência inválida com SQLSTATE `23503`.
- Nova conferência somente de leitura: assinaturas das 29 FKs compatíveis; zero mudanças de metadados desde a aplicação. O usuário sintético transitório e todas as fixtures foram revertidos.
- Na B2-B.2, a correção de nomes foi exercitada sem novo erro de nome. A suite parou em um novo erro do dado de teste: destino obrigatório definido como NULL, retornando `23502` em vez de `23503`. Nenhuma escrita foi repetida após isso.
- A nova correção preserva o destino sintético válido e testa a FK de origem; foi preparada somente offline, com regressão e guard contra NULL obrigatório.
- Preflight de concorrência: duas sessões independentes e transações simultâneas comprovadas somente por leitura. Escritas concorrentes não executadas; critério BLOCKED.
- Não comprovados: persistência por DML, precisão via driver, histórico por UPDATE/DELETE, concorrência e deduplicação transacional. **Não foram declarados PASS.**
- TypeScript: mesmos 362 diagnósticos legados, zero novos.
- Sem alterações de autenticação/sessões, OIDC, storage real, telas, endpoints, journal ativo, migrations antigas, restart, deploy ou Production.
- Evidências preservadas em `generated-artifacts/emendas-b2b/`, fora de Git/publicação; relatórios 56–60 atualizados.

## Decisão necessária

Uma eventual retomada exige liberação e deve usar **somente o cenário territorial corrigido e as demais verificações pendentes**, preservando os guards e a exceção sintética. Não é necessário mudar tabelas. **Não reaplicar DDL**, remover FKs, renomear constraints para satisfazer assertions, alterar a tabela legada ou contornar triggers. O relatório 62 registra a parada e o estado final: ator ausente, 17 tabelas vazias, zero mudanças de catálogo e 362 diagnósticos TypeScript preexistentes, sem novos. Aguardar autorização expressa; B3 não iniciada.

**B3 não iniciada. Aguardar autorização expressa.**
