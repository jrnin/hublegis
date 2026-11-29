# 57 — Sprint B2-B: aplicação de migrations

> **Continuidade B2-B.3: PASS.** Auditoria prévia, 36 testes offline, 88 cenários transacionais e concorrência real aprovados exclusivamente em heliumdb. Rollback confirmado, ator ausente, 17 tabelas vazias, catálogo inalterado e zero novos diagnósticos TypeScript. Nenhuma migration reaplicada; B3 não iniciada. Ver [relatório final 63](63-sprint-b2b3-homologacao-final.md). O conteúdo abaixo preserva os resultados históricos anteriores.

**Aplicação da estrutura: PASS, somente em `heliumdb`. Homologação: BLOCKED após falha de assertion na retomada dos testes.**

## Verificações executadas sem escrita

- `APP_RUNTIME_MODE=development` explícito e `DEV_DATABASE_NAME=heliumdb` confirmados na configuração.
- `current_database()` retornou `heliumdb` nas consultas Development. Não houve conexão ao banco proibido `neondb`.
- A validação existente da URL do runtime contra host/nome de Development passou, sem revelar URL, credenciais ou host.
- O runtime confirmou simulação de storage e efeitos externos. Seis testes de proteção passaram, incluindo bloqueio de rede dos adapters e ausência das rotinas de mutação no startup.
- O usuário efetivo tem CREATE em `public` e REFERENCES em `users`; PL/pgSQL está disponível. Não foram identificados event triggers ativos que ampliariam efeitos do DDL.
- A dependência `public.users.id` existe como `varchar NOT NULL` com PK. Nenhum registro de usuário foi consultado.
- A pesquisa de nomes propostos não identificou objetos conflitantes do módulo.

## Gate, recuperação e aplicação executados

O bloqueio inicial de escopo foi resolvido pela autorização expressa do usuário para os triggers internos das três FKs em `users` e para um usuário de teste inativo, sem credenciais, exclusivamente em transação com ROLLBACK. A autorização não incluiu mudanças de autenticação, sessões ou Production.

Antes de aplicar definitivamente:

1. Foram revalidados modo, alvo, privilégios, ausência de conflitos e checksums do SQL.
2. Foram registradas impressões digitais de **1.392 entradas de metadados** anteriores, sem dados pessoais.
3. Foi aberta transação com guard `current_database()='heliumdb'`, search_path explícito, timeouts, advisory lock e SAVEPOINT anterior ao DDL.
4. O pacote e o suplemento foram ensaiados, validados e revertidos ao SAVEPOINT; depois foi feito ROLLBACK da transação.
5. Uma nova leitura do catálogo comprovou **zero diferenças** nas 1.392 entradas após esse ensaio de recuperação.
6. O mesmo pacote foi aplicado em nova transação guardada, com COMMIT após validação da estrutura.

O ponto de recuperação foi **transacional, anterior ao DDL**, com reversão ensaiada. A impressão digital do catálogo é evidência de comparação, não backup de dados. Não foi criado nem alegado um backup integral ou um checkpoint externo específico; o SAVEPOINT já encerrado não oferece restauração após COMMIT.

### Recibo

| Campo | Valor |
|---|---|
| Banco confirmado na execução | `heliumdb` |
| Transação de aplicação | `4338` |
| Instante registrado, UTC | `2026-11-06 18:09:19.11638` |
| SQL aplicado | `0000_emendas_foundation_review.sql` + `history-guards.review.sql` |
| Identificação exata do pacote | SHA-256 de ambos os arquivos registrados em 56, sem alteração |
| Método | Somente o SQL aprovado, via execução transacional explícita em Development; sem migrator genérico ou migrations legadas |

O journal independente de revisão **não foi integrado nem marcado como executado** no journal ativo. Os comentários históricos de revisão dos arquivos foram preservados para manter os checksums. O recibo deste documento registra a execução; **não reaplicar o bundle**.

| Item | Resultado |
|---|---|
| Tabelas criadas | 17 `emendas_*`, todas vazias na conferência posterior |
| Migrations executadas | O pacote identificado acima e seu suplemento, somente Development |
| FKs/CHECKs/UNIQUEs | 29 FKs e 33 CHECKs validados no catálogo; 14 UNIQUEs |
| Índices explícitos | 24 válidos, além dos índices implícitos de PK/UNIQUE |
| Função/triggers de histórico | Uma função e seis triggers explícitos habilitados |
| Objetos internos em `users` | Seis triggers RI autorizados, provenientes das três FKs |
| Journal/ledger alterado | Nenhum |
| Registros persistidos por fixtures | Nenhum; primeiro erro antes do ator, retomada com fixtures transitórias revertidas |
| Seeds, restart, push, deploy | Não executados |

## Conferência posterior e recuperação

As 1.392 entradas de metadados preexistentes permaneceram idênticas; as adições externas aos objetos do módulo foram somente os seis triggers RI autorizados em `users`. Não houve alteração de colunas, constraints, sequências ou definição de objetos preexistentes.

A falha dos testes não reverte o COMMIT anterior do DDL: a estrutura aplicada permanece. Somente a transação de fixtures foi interrompida/revertida. Consultas posteriores confirmaram zero linhas nas 17 tabelas e ausência do ator sintético.

Na retomada expressamente autorizada, não houve reaplicação do bundle, novo CREATE/ALTER ou alteração de constraints. A transação de teste avançou até uma assertion de nome de FK; após o erro, não foram feitas novas escritas. O rollback das fixtures foi novamente confirmado. A comparação do catálogo com o estado pós-aplicação encontrou **zero mudanças de metadados**.

Os catálogos por hash, recibos do ensaio/aplicação e a falha foram preservados em `generated-artifacts/emendas-b2b/`, excluído de Git e publicação. Não contêm credenciais nem linhas reais de usuários.

Não foi executado rollback pós-COMMIT, DROP ou ajuste corretivo de schema. Uma reversão estrutural futura exige plano e autorização específicos; não usar exclusão de históricos como recuperação improvisada.

Em eventual nova retomada, **não reaplicar migrations**: validar estrutura, nomes físicos das colunas, limite de identificadores e assinaturas das constraints; executar somente os testes autorizados, sob liberação após o erro inesperado.

## B2-B.2 — nenhuma nova aplicação

Somente a transação de teste foi executada. Ela foi interrompida no cenário territorial por `23502` em vez do `23503` esperado. Após isso, foram realizadas somente conferências por leitura e correções offline.

Confirmados novamente: `heliumdb`, 17 tabelas vazias, ator sintético ausente e **zero diferenças nas 1.999 entradas de metadados** entre o início e o fim desta etapa. Os checksums do DDL, suplemento, snapshot e journal de revisão permanecem idênticos. Não houve reaplicação, seed, restart ou deploy.

O relatório 62 discrimina a falha do teste e os critérios ainda não homologados. O COMMIT original da estrutura continua válido e não foi revertido.
