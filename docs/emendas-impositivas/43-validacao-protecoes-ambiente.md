# 43 — Validação das proteções de ambiente

## Método

Inspeção estática e testes de unidade/adaptadores com dados sintéticos em memória. Processo de testes iniciado com ambiente limpo (`env -i`), sem herdar credenciais ou conexões do workspace. Testes R2 existentes utilizam requests injetados simulados; o teste dos adaptadores padrão substitui `fetch` por função que recusa rede.

Nenhum servidor da aplicação foi reiniciado. Nenhuma chamada a banco, storage remoto, Resend, OIDC ou produção foi usada para testar as alterações.

## Comandos executados

```sh
env -i PATH="$PATH" HOME="$HOME" NODE_ENV=test \
  ./node_modules/.bin/tsx --test \
  server/environment/protections.test.ts \
  server/news/r2Files.test.ts \
  server/documents/r2Files.test.ts \
  server/bulkRecords/r2Files.test.ts \
  server/procurement/r2Files.test.ts

./node_modules/.bin/tsc --noEmit --incremental false
git diff --check
```

## Resultados

| Verificação | Resultado | Evidência/limitação |
|---|---|---|
| Testes isolados | PASS | 22 testes passaram na execução final. |
| Política de ambientes | PASS | Padrão seguro, modos desconhecidos, produção incompleta e combinações contraditórias cobertos. |
| Validação de alvo | PASS unitário | Host/nome ausentes ou divergentes recusados; autorização de schema explícita exigida. Dados sintéticos, sem conexão. |
| R2 | PASS unitário | Round-trip em memória, confirmação de tamanho/chave, remoção e rejeição de bucket compartilhado; contratos antigos de adaptadores mantidos. |
| App Storage | PASS unitário | Escrita/leitura/exclusão em memória, bloqueio de bucket real, geração e normalização da referência local. |
| Resend | PASS unitário | Retorno simulado, recusa de consulta a envio real e scheduler inativo sem rede. |
| Inicialização | PASS estático | Não chama rotinas antigas de escrita nem migrations/seeds nas rotas inspecionadas. |
| Middleware único de sessão | PASS estático | Removido middleware duplicado; dev usa store e chave em memória. |
| Login real e regressão de sessão | BLOCKED | Sem reinício nem acesso ao runtime; transição do store produtivo necessita validação autorizada. |
| Upload completo pela UI/local HTTP | BLOCKED | Não foi executado navegador nem servidor; contratos unitários não comprovam o fluxo inteiro. |
| TypeScript global | FAIL | A checagem do projeto retorna diagnósticos, inclusive `email_verified` em helper legado e referência a `pool` inexistente em `storage.ts`. Não foi ampliado o escopo para corrigir esses módulos. |
| Whitespace/diff | PASS | `git diff --check` sem erros. |
| Ativação e conexão efetiva de cada runtime | BLOCKED | Nenhum reinício/configuração/publicação nesta etapa; código do servidor em execução pode ser anterior. |

A primeira execução do novo teste integrado revelou que o mock R2 precisava retornar o envelope de confirmação e `Content-Length` esperados pelos adaptadores. O contrato foi corrigido; a execução final dos 22 testes passou.

## Identidade dos bancos e sessões

Evidência da validação anterior (documento `40`): recursos gerenciados distintos, Development `heliumdb` e Production `neondb`. Não houve nova consulta nesta implementação. A evidência continua limitada à ferramenta gerenciada, não ao cliente da revisão publicada.

O código atualizado usa `DATABASE_URL`, compara host/nome com allowlist dev e consulta o nome antes de registrar rotas. A comprovação prática depende de configurar identificadores verificados; não foram adivinhados nem extraídos de credenciais.

Sessões dev passam a residir somente na memória do processo, não no PostgreSQL. Sessões production estão configuradas para o `DATABASE_URL` produtivo, mas o destino efetivo e a compatibilidade da revisão publicada não foram testados. A produção atual não recebeu as alterações.

## Restrições observadas

Sem migrations, seeds, criação de tabelas, testes com escrita externa, uploads remotos, alterações de dados produtivos, deploy ou Fase B. Nenhum segredo foi exibido ou usado nos testes.
