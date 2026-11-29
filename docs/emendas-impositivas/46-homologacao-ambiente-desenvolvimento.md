# 46 — Homologação do ambiente de desenvolvimento

## TypeScript: comparação controlada

Foi usado o snapshot Git imediatamente anterior à introdução das proteções. As fontes foram extraídas somente para diretório temporário em `/tmp`, com as mesmas dependências já instaladas. Incluídos `client/src`, `server`, `shared`, `scripts`, `tsconfig.json`, `package.json` e `vite.config.ts`, para evitar diferenças artificiais de imports ausentes.

Comando em ambos os contextos:

```sh
tsc --noEmit --incremental false
```

| Medida | Antes das proteções | Atual |
|---|---:|---:|
| Exit code | 2 | 2 |
| Diagnósticos TypeScript | 362 | 362 |
| Diagnósticos novos, após normalizar raiz e posições | — | 0 |
| Diagnósticos removidos | — | 0 |

A comparação considerou arquivo, código TS, mensagem e multiplicidade; normalizou os caminhos absolutos temporários e desconsiderou deslocamentos de linha/coluna.

### Classificação

- **Anteriores às proteções:** os 362 diagnósticos atuais foram encontrados na versão anterior.
- **Introduzidos pelas proteções:** nenhum diagnóstico atual identificado; nenhum arquivo em `server/environment/` apresentou diagnóstico.
- **Não relacionados às proteções:** frontend/rotas/componentes (207), servidor (153) e scripts importados (2). Contagens referem-se a diagnósticos, não a arquivos ou causas independentes.
- **Categorias frequentes:** propriedades inexistentes (`TS2339`), nomes ausentes (`TS2304`), tipos incompatíveis (`TS2322` / `TS2345`), tratamento de `unknown` (`TS18046`) e configuração de target/iteração.
- **Exemplos preexistentes:** `email_verified` em helper legado de `server/index.ts`; referência a `pool` inexistente em `server/storage.ts`; incompatibilidade de opções em `server/vite.ts`; tipos de páginas de login nas rotas do cliente.
- **Impedimento à inicialização confirmado estaticamente:** ausência da allowlist exigida pelo módulo de banco. Não é um erro TypeScript.
- O comando dev usa `tsx`, não executa `tsc` antes de iniciar. Portanto o exit code do TypeScript, sozinho, não prova que o servidor não inicia. Nomes/propriedades inexistentes podem causar falhas quando os respectivos caminhos forem executados; não se afirma segurança de todos esses caminhos sem runtime.

**Nenhuma correção de código foi realizada:** não havia erro comprovadamente introduzido pelas proteções a corrigir, e o usuário restringiu alterações de funcionalidades/módulos existentes.

## Testes isolados executados

```sh
env -i PATH="$PATH" HOME="$HOME" NODE_ENV=test \
  ./node_modules/.bin/tsx --test \
  server/environment/protections.test.ts \
  server/news/r2Files.test.ts \
  server/documents/r2Files.test.ts \
  server/bulkRecords/r2Files.test.ts \
  server/procurement/r2Files.test.ts
```

**PASS — 22 testes, 22 aprovados, zero falhas.**

Processos sem herdar credenciais do workspace. Dados sintéticos, armazenamento em memória, requests simulados injetados nos testes R2 existentes. O teste dos adaptadores padrão impede `fetch` real. Não foram usados registros reais de usuários.

## Matriz de homologação

| Requisito | Resultado | Alcance da evidência |
|---|---|---|
| 22 testes anteriores | PASS | Reexecutados nesta etapa |
| Política de configuração e recusa de alvos divergentes | PASS | Unitário, identificadores sintéticos |
| Upload simulado e normalização | PASS unitário / BLOCKED no servidor | Adaptadores em memória; sem teste HTTP/browser |
| Ausência de escrita em R2 real | PASS nos testes e no código carregado | Adaptadores default simulados e requests reais de mídia retornaram ausência no namespace sintético; nenhum conector real chamado |
| Ausência de escrita em App Storage compartilhado | PASS nos testes; nenhuma escrita observada | Cliente bloqueia buckets compartilhados no modo dev |
| Ausência de envio real Resend | PASS nos testes/código; nenhum envio observado | Transporte simulado e scheduler inativo em dev |
| Ausência de migrations automáticas | PASS estático e no startup observado | Rotas registradas sem migrations; logs de startup sem DDL/seed |
| Inicialização efetiva das proteções | PASS | Workflow reiniciado após a verificação; process guard comparou host do `DATABASE_URL` ao `PGHOST` runtime e confirmou `current_database() = heliumdb` antes de registrar rotas |
| Login com identidade sintética autorizada | BLOCKED | Não foi feita identidade sintética nem login |
| Persistência de sessão entre requisições | BLOCKED | Configuração dev em memória inspecionada; fluxo HTTP não exercitado |
| Logout | BLOCKED | Nenhum usuário real ou sintético autenticado |
| TypeScript global | FAIL preexistente | 362 diagnósticos na base e atual, zero novos |

## Reinício e efeitos externos

O workflow `Start application` foi reiniciado exclusivamente após configurar `APP_RUNTIME_MODE=development` e `DEV_DATABASE_NAME=heliumdb` no escopo Development. O servidor atendeu na porta 5000 e a página inicial foi capturada.

O carregamento e a verificação da identidade executam SELECTs no banco de desenvolvimento, sem migrations/DDL. Requests da página inicial fizeram leituras públicas de dados existentes no banco dev (incluindo registros públicos de vereadores), portanto esses requests não contam como uso exclusivo de dados sintéticos. Não foi feito login nem usado usuário para autenticar. Não ocorreram uploads remotos, envios, migrations, seeds ou escritas no banco. A publicação não foi consultada/reiniciada e não houve deploy.

O preview causou uma falha num caminho de documentos (`Cannot read properties of null (reading 'map')`) e retornos 404 para mídias ausentes do storage simulado; registrar como pendência independente. A inicialização permaneceu ativa.

A inicialização chamou descoberta OIDC de leitura; abrir a página também acionou o endpoint de clima. Não foram feitas alterações nesses serviços, e não se testou login contra o provedor. São acessos externos de leitura observados, não escondidos como se o desenvolvimento não tivesse chamadas externas.

**Ainda não homologados:** login com identidade sintética, persistência de sessão entre requisições, logout e formulário de upload de ponta a ponta. Não foram autenticados usuários reais; contudo, a página pública leu registros já existentes em Development, conforme observado acima.

Testes unitários aprovados não são homologação do servidor em execução.
