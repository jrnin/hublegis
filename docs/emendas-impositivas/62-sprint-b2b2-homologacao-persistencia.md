# HABITALEGIS — Sprint B2-B.2: homologação de persistência

> **Continuidade B2-B.3: PASS.** Auditoria prévia, 36 testes offline, 88 cenários transacionais e concorrência real aprovados exclusivamente em heliumdb. Rollback confirmado, ator ausente, 17 tabelas vazias, catálogo inalterado e zero novos diagnósticos TypeScript. Nenhuma migration reaplicada; B3 não iniciada. Ver [relatório final 63](63-sprint-b2b3-homologacao-final.md). O conteúdo abaixo preserva os resultados históricos anteriores.

**Resultado global: BLOCKED. Execução de persistência: FAIL em cenário de teste; rollback: PASS.**

## 1. Autorização e limites

Continuidade autorizada pelo anexo B2-B.2, exclusivamente em Development, banco `heliumdb`. `neondb` é proibido e não foi conectado.

Não foram reaplicadas migrations, alterados schemas/constraints, modificado o snapshot, executados seeds ou criadas contas permanentes. Não houve alteração de autenticação/sessões, endpoints, telas, serviços ou deploy. B3 não foi iniciada.

Permanece a exceção previamente autorizada: ator inteiramente sintético, inativo, sem e-mail, senha ou login, somente dentro da transação revertida. Nenhuma identidade real foi usada.

## 2. Pré-condições

| Verificação antes das escritas | Resultado/evidência |
|---|---|
| `APP_RUNTIME_MODE=development` explícito | PASS; modo conferido pelo guard local |
| URL efetiva versus host/nome Development configurados | PASS; `assertDatabaseConnection`, sem imprimir URL ou credenciais |
| Banco da execução | PASS; `current_database()='heliumdb'` |
| Production | Não conectado; nenhuma chamada ao alvo production ou URL Neon |
| 17 tabelas vazias | PASS; transação somente leitura e contagem de todas as tabelas |
| Ator sintético ausente | PASS antes da inserção |
| Fixtures positivas | 18 instruções conferidas: nomes de colunas e campos obrigatórios no catálogo |
| Constraints físicas | 93 entradas de catálogo; 81 expectativas nominais do plano conferidas |
| Migrations automáticas | Módulo fora do schema/migrator ativo; scripts/configuração e teste de startup conferidos; nenhum comando de migration invocado |
| Escritas reversíveis | BEGIN, SAVEPOINT anterior às fixtures, subtransações de assertions e ROLLBACK |
| Autenticação/storage/serviços externos | Não importados/acionados pelo plano; fixtures são somente SQL sintético |

O catálogo é impressão digital de metadados, não backup de dados. A inspeção de fixtures positivas não foi suficiente para detectar a mutação negativa incorreta descrita abaixo.

## 3. Plano executado e identificação das constraints

Artefatos em `generated-artifacts/emendas-b2b2/`, excluídos de Git e publicação:

- `preflight-manifest.json`: colunas e constraints físicas, sem registros reais.
- `catalog-before.json` / `catalog-after.json`: impressões digitais dos metadados.
- `persistence-test.sql`: plano efetivamente executado.
- `persistence-receipt.txt`: erro retornado pela execução.
- `concurrency-preflight.json`: prova somente leitura de sessões/transações distintas.
- `final-state.json`: estado final e ausência de novas escritas após a falha.
- `offline-tests.txt` / `typescript-current.txt`: verificações locais.
- `next-persistence-test.sql`: correção posterior, **não executada no banco**.

SHA-256 do plano executado:
`880760e34b0e8c9b6d12a4c802f87a93f24c61f59b3d94e4e295c416937a168d`.

O plano continha 88 casos negativos: 29 FKs, 33 CHECKs, 14 testes de unicidade (incluindo chaves cobertas por PK mais forte), deduplicação, moeda/precisão, escopo e seis rejeições de histórico.

O limite confirmado é 63 bytes. A FK de município de organização tem nome físico:
`emendas_organizations_municipality_id_emendas_municipalities_id`.
Seu nome lógico de snapshot tem 66 caracteres ASCII; o nome físico foi validado, não renomeado. Todas as expectativas nominais foram conferidas com o catálogo antes da execução.

Cada rejeição deve coincidir com SQLSTATE e constraint esperados. Casos de FK sem constraint específica são proibidos pelo gerador. Para históricos, o plano exige `55000`, mensagem de proteção e contexto da função de guarda; esse trecho não foi alcançado nesta execução.

## 4. Falha observada e parada

O laço chegou a `scope:other-existing-municipality`, caso **82/88**:

| Campo | Esperado | Obtido |
|---|---|---|
| SQLSTATE | `23503` | `23502` |
| Constraint física | `em_event_source_fk` | Vazia na mensagem da assertion |
| Alvo pretendido | FK de organização de origem no município | NOT NULL do destino |
| Dado de teste | Demais campos válidos | `destination_organization_id=NULL`, apesar de obrigatório |

A mutação foi introduzida ao isolar a FK de origem. O catálogo já indicava que o destino era NOT NULL. O erro é do cenário de teste, não evidência de defeito na FK. A assertion recusou corretamente o erro diferente; não foi aceito um erro genérico como sucesso.

Os casos anteriores foram percorridos, mas o bloco DO abortou antes de emitir o recibo agregado com resultados individuais. Não se fabricam SQLSTATEs obtidos ou resultados individuais ausentes. A suite consolidada permanece sem aprovação.

Foram suspensas novas escritas imediatamente. A partir daí houve somente consultas de conferência e alterações offline dos testes/relatórios.

## 5. Verificações pendentes

| Grupo | Estado |
|---|---|
| Inserções positivas | Executadas dentro da transação; revertidas. As assertions positivas finais não foram alcançadas |
| FKs, CHECKs, unicidade e deduplicação | Laço avançou por esses grupos, mas sem recibo agregado final; homologação consolidada pendente |
| Dinheiro | Rejeições negativas precedem a falha; round-trip positivo do maior valor exato e assertions finais não alcançados |
| Relacionamentos institucionais | Cenário territorial adicional falhou por NOT NULL antes da FK pretendida |
| UPDATE dos três históricos | Não alcançado |
| DELETE dos três históricos | Não alcançado |
| Integridade transacional/rollback | Reversão confirmada por leitura após a falha |

Não se substitui teste de UPDATE/DELETE por presença de triggers no catálogo nem por comandos que não atinjam linhas.

## 6. Concorrência

Foi criado um runner manual, separado do aplicativo, com modos `--preflight-only` e `--run-authorized`. O primeiro foi executado: duas conexões PostgreSQL independentes no `heliumdb`, com transações simultâneas READ COMMITTED, seguidas de ROLLBACK.

**Isso comprova apenas as pré-condições de isolamento, não aprovação dos conflitos concorrentes.**

O modo com escritas foi preparado com:

- Somente municípios/organizações sintéticos e guard de banco.
- Transações nas duas conexões, ROLLBACK e cleanup em `finally`.
- `lock_timeout=800ms`, `statement_timeout=4s`, timeout de conexão de 2s e de transação ociosa de 10s.
- Observação do peer bloqueador, rejeição esperada `55P03`, visibilidade de FK `23503`, chave duplicada `23505` e reutilização após rollback.
- Nomes físicos de constraints conferidos pelo catálogo; nenhum teste de carga, COMMIT ou serviço externo.

**Esse modo não foi executado**, pois a suite principal falhou e exigiu parada. Todos os seus resultados de conflito/rollback concorrente são BLOCKED, não PASS. O `status: PASS` no artefato de preflight refere-se exclusivamente às verificações de leitura.

## 7. Rollback e estado final

Conferência somente leitura, após a falha:

- Banco: `heliumdb`.
- Ator sintético: **ausente**.
- Registros nas 17 tabelas: **zero em todas**.
- Entradas de metadados comparadas: **1.999 antes e depois; zero diferenças**.
- DDL, suplemento, snapshot e journal revisado: checksums originais preservados.
- Nenhuma migration reaplicada ou mudança de schema.

O SQL executado somente atingiu fixtures recém-inseridas em tabelas inicialmente vazias e o ator de ID sintético previamente ausente. Não houve comando de alteração de registro legado real; os efeitos de fixtures foram revertidos. Essa conclusão é sobre as operações de teste, não uma alegação de congelamento de toda atividade do aplicativo.

O COMMIT anterior da estrutura permanece; rollback das fixtures não significa remover as tabelas. Não foi executado DROP, restore ou recuperação pós-COMMIT.

## 8. Verificação offline e TypeScript

- **34 testes offline: PASS**, incluindo três regressões novas de FK específica, destino obrigatório e segurança do runner manual.
- Nenhum desses testes locais usou credenciais, conectou ao banco ou acionou serviço externo.
- TypeScript isolado dos arquivos de teste/runner: PASS.
- TypeScript global: **362 diagnósticos preexistentes, zero novos, zero removidos**, comparados por arquivo/código/mensagem com a linha de base.
- O `tsc` global continua retornando erro por causa dos diagnósticos legados; não é um build global limpo.

As correções necessárias de compatibilidade TypeScript no novo runner/teste foram feitas offline; a comparação final voltou integralmente à linha de base.

## 9. Matriz de aceite B2-B.2

| Critério | Resultado | Evidência/limite |
|---|---|---|
| 1. Ambiente Development confirmado | PASS | Modo explícito e guard |
| 2. Banco heliumdb confirmado | PASS | Runtime e consultas de execução |
| 3. Assertions corrigidas e validadas | FAIL | Nomes físicos conferidos, mas cenário territorial introduziu NULL obrigatório; correção posterior somente offline |
| 4. Integridade referencial aprovada | BLOCKED | Suite interrompida antes de concluir cenário territorial e recibo consolidado |
| 5. CHECKs e unicidade aprovados | BLOCKED | Grupos precederam a falha, sem recibo final individual; não declarar homologação consolidada |
| 6. Valores monetários aprovados | BLOCKED | Assertions positivas de round-trip não alcançadas |
| 7. Proteção de históricos aprovada | BLOCKED | Seis casos UPDATE/DELETE não alcançados |
| 8. Concorrência validada | BLOCKED | Somente preflight de leitura executado |
| 9. Rollback comprovado | PASS | Conferência por leitura, sem resíduos |
| 10. Ausência de registros sintéticos | PASS | Ator ausente e 17 tabelas vazias |
| 11. Nenhum diagnóstico TypeScript novo | PASS | 362 → 362; diferença de assinaturas zero |
| 12. Nenhuma alteração em Production | PASS | Nenhuma conexão/operação produtiva realizada |

## 10. Correção preparada e decisão de continuidade

A correção preserva o destino sintético válido do município B (`chamber` daquele município), enquanto mantém a organização de origem incompatível, isolando `em_event_source_fk`. Não usa NULL em campo obrigatório. O gerador agora rejeita mutações NULL para colunas NOT NULL do snapshot; há regressão específica.

SHA-256 do plano preparado, **não executado**:
`593a6aaf97c6db418d8bca6fca0f34301f9b6b2cdcb13f440d6b6d0b769737b4`.

Riscos/pendências: faltam a execução consolidada bem-sucedida, as provas positivas finais, os seis testes de históricos e os conflitos concorrentes. Revalidar também os dados negativos contra o catálogo, não apenas as fixtures positivas.

**Não repetir escritas nesta etapa após a falha. Não reaplicar migrations. Aguardar autorização expressa para continuidade ou próxima sprint; não iniciar B3.**
