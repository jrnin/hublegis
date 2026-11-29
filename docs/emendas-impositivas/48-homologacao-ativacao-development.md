# 48 — Homologação da ativação em Development

## Resultado executivo

**PASS — proteções carregadas no servidor de desenvolvimento.**
**BLOCKED — homologação completa de autenticação/sessão; Fase B não iniciada.**

Ativação realizada exclusivamente no workflow `Start application`, configurado com `npm run dev`, porta 5000. O workflow reiniciou e permaneceu `running`. Nenhum workflow produtivo foi reiniciado, e nenhum deploy foi feito.

## Condições antes do reinício

| Condição | Evidência | Resultado |
|---|---|---|
| Processo no ambiente Development | Workflow é `npm run dev`; configurações scoped Development `APP_RUNTIME_MODE=development`. | PASS |
| Banco alvo | Nome `DEV_DATABASE_NAME=heliumdb`; no startup, host da URL da conexão comparado ao `PGHOST` runtime-managed e `current_database()` comparado ao nome confirmado. O servidor iniciou. | PASS |
| Production separado | Metadados previamente confirmados: Development `heliumdb`, Production `neondb`; Deployment Autoscale permanece separado do workflow `npm run dev`. Não houve ação sobre Production. | PASS |
| Migrations/seeds automáticos removidos | Inspeção estática das rotas/startup não encontrou chamadas de migrations, seeds ou reparos. Helpers de schema antigos em alguns módulos não têm call sites de registro. `ALLOW_DEV_SCHEMA_CHANGES` não está configurado. | PASS |
| Storage simulado | Adaptadores de R2 e cliente App Storage redirecionam para armazenamento sintético em memória sob `APP_RUNTIME_MODE=development`; bucket compartilhado é recusado. | PASS |
| Resend simulado | `sendEmail` retorna resultado simulado; transporte de aviso não instancia conector em dev; scheduler retorna sem iniciar. | PASS |
| Serviços externos com efeitos de escrita | Storage e envio de e-mail não fazem requests externos em desenvolvimento; testes do transporte simulado passaram. Login real/OIDC não foi tentado. | PASS para os caminhos de escrita cobertos |
| Sessão exclusiva dev | Middleware duplicado removido. `MemoryStore` por processo, chave aleatória em memória, cookie host-only `urania.dev.sid`; sem uso de `SESSION_SECRET` ou store PostgreSQL nesse ramo. | PASS estático/configuração; persistência de sessão não homologada |
| Reinício sem afetar publicação | Reiniciado somente `Start application`. Nenhuma ferramenta de deploy/restart da publicação foi usada. | PASS |

As variáveis não secretas já estavam configuradas no Development: `APP_RUNTIME_MODE=development`, `DEV_DATABASE_NAME=heliumdb`. Não foi necessário definir `DEV_DATABASE_HOST`: a proteção compara com `PGHOST` runtime-managed. Nesta Sprint não houve alteração de configuração, banco ou código.

## Testes

### Suíte isolada — PASS

Executada em processo com ambiente limpo, sem credenciais herdadas:

```sh
env -i PATH="$PATH" HOME="$HOME" NODE_ENV=test \
  ./node_modules/.bin/tsx --test \
  server/environment/protections.test.ts \
  server/news/r2Files.test.ts \
  server/documents/r2Files.test.ts \
  server/bulkRecords/r2Files.test.ts \
  server/procurement/r2Files.test.ts
```

**22 passaram, 0 falharam.** Verifica modo seguro, validação de alvo, transporte de arquivos sintéticos, rejeição de bucket compartilhado, e-mail simulado, scheduler inativo e ausência de migrations automáticas nos caminhos verificados.

### Upload HTTP sintético — PASS

Usado um servidor Express efêmero em loopback (`127.0.0.1`, porta aleatória), `NODE_ENV=development`, banco não acessado e conteúdo sintético `synthetic-upload-only`. A URL local `/api/development-storage/...` aceitou PUT, o caminho foi normalizado e os bytes foram lidos de volta do cliente `development-simulated`; em seguida, o objeto em memória foi removido. Nenhum cliente Cloudflare/App Storage remoto foi chamado.

Um primeiro teste dessa leitura falhou por duplicar o nome do bucket na chave usada pelo próprio teste; a rota já retornava HTTP 200. Corrigida somente a chave de leitura no comando de verificação, a prova local completa passou. Não foi alterado código da aplicação.

### Login, sessão e logout — BLOCKED

Não foi encontrada nem fornecida uma identidade sintética autorizada. Não criei usuário, não usei conta real e não tentei login via OIDC. Portanto não afirmo que login, persistência entre requisições ou logout estejam homologados operacionalmente. A configuração e a separação da sessão dev foram verificadas por código e configuração.

## Evidências de isolamento

- O processo de Development passou pela guarda antes de registrar as rotas e atendeu na porta 5000.
- Os arquivos simulados existem apenas na memória do processo; não persistem depois do encerramento.
- O upload de teste foi limitado a loopback e objeto sintético.
- Testes foram executados com `env -i`; requests simulados impedem uso de rede em seus cenários.
- Não foram feitos uploads em buckets, chamadas de escrita a serviços externos, migrations, seeds ou escritas no banco.
- Não foi realizado login e não foram usados usuários nem documentos reais nos testes. Não houve navegação para páginas públicas que consultem registros de cidadãos/vereadores.
- O startup existente chama discovery OIDC de leitura; não foi alterado. A autenticação externa não foi exercitada.

## Falhas e pendências

- TypeScript global permanece com 362 diagnósticos, sem novos em comparação à versão anterior às proteções (`46`). Nenhum TypeScript global foi corrigido nesta Sprint.
- Login sintético, persistência efetiva da sessão no ciclo HTTP e logout permanecem BLOCKED até haver identidade de teste autorizada sem dados reais.
- Upload público pela interface principal não foi testado com formulário/usuário autenticado; foi validada a rota local de upload simulado em um servidor efêmero.
- O workflow do mockup sandbox estava separado desta homologação; não foi reiniciado.

## Arquivos/configurações

Nenhum arquivo ou configuração foi alterado nesta Sprint. Foram consultados metadados de configuração e workflow, executados testes locais sem credenciais e reiniciado exclusivamente `Start application`.

## Recomendação

**Manter a Fase B parada.** As proteções de armazenamento, Resend, alvo do banco e inicialização estão carregadas em Development. Antes de iniciar a Fase B, decidir se a homologação de login/sessões é obrigatória e, se for, disponibilizar uma identidade de teste autorizada sem acessar ou criar contas reais. A Sprint não autoriza nem inicia a Fase B.
