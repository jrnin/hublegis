# 45 — Validação pré-ativação

## Escopo e decisão

Sprint 0.2R.3, projeto Replit existente da Câmara Municipal de Urânia.
**Resultado: PASS para a ativação controlada em Development; homologação completa ainda BLOCKED.**

Após confirmar os identificadores não secretos, configurei somente `APP_RUNTIME_MODE=development` e `DEV_DATABASE_NAME=heliumdb` no escopo Development. Ajustei a proteção de host e seu teste automatizado. Reiniciei somente o workflow `Start application`. Nenhum secret, banco, schema ou configuração compartilhada/produtiva foi alterado.

## Configuração observada

Consulta de metadados do ambiente Development, sem valores de segredos:

| Item | Evidência | Resultado |
|---|---|---|
| `DATABASE_URL` | Existe e é runtime-managed. Não foi lido o valor. | BLOCKED para identidade efetiva do cliente |
| `PGHOST` / `PGDATABASE` | Reportados como runtime-managed; valores não disponibilizados pela consulta de existência. | BLOCKED para preencher allowlist com evidência suficiente |
| `DEV_DATABASE_HOST` | Não configurado; o código compara com `PGHOST`, runtime-managed. | PASS no startup |
| `DEV_DATABASE_NAME` | `heliumdb`, confirmado pela leitura de metadados no banco Development e definido apenas no escopo Development. | PASS no startup |
| `APP_RUNTIME_MODE` | `development`, configurado apenas no escopo Development. | PASS |
| `ALLOW_DEV_SCHEMA_CHANGES` | Ausente. | PASS — manutenção não autorizada por configuração |
| `SESSION_SECRET` | Existente; nenhum valor acessado. | Não é usado pela nova sessão dev em memória |
| Storage compartilhado | Persistem configurações compartilhadas `CLOUDFLARE_R2_BUCKET=camaraurania` e `PROCUREMENT_STORAGE_PROVIDER=r2`. | FAIL se executadas pela versão antiga; nova versão simula os adaptadores padrão |

O processo foi reiniciado depois da configuração. Antes de montar as rotas, validou internamente a correspondência entre o host da URL de conexão e `PGHOST`, e confirmou `current_database() = heliumdb`. Os valores da URL e do host não foram impressos. O servidor atendeu na porta 5000 e a página inicial carregou. Isso comprova o alvo do workflow Development, não o alvo/revisão da publicação.

## Banco efetivo

A validação anterior confirmou recursos gerenciados distintos (Development `heliumdb`, Production `neondb`; documento `40`). O runtime Development atual passou a validação de nome e host descrita acima.

O cliente da aplicação usou a conexão provisionada no próprio workspace; apenas o resultado não sensível do nome do banco foi comparado. Nenhuma URL, hostname, username ou senha foi exibida. A consulta de startup foi somente SELECT; migrations e seeds não foram executados.

## Sessões, storage e e-mail

- Na versão local, Development usa `MemoryStore` do processo e chave aleatória em memória, sem reutilizar a chave de produção; cookie exclusivo `urania.dev.sid`.
- O middleware duplicado foi retirado; o PostgreSQL permanece apenas no ramo produtivo da configuração de sessão.
- Os adaptadores padrão R2/App Storage são simulados no modo Development. Os testes executados em ambiente sem credenciais demonstram operação em memória e rejeição de bucket real.
- Resend é simulado; consultas de IDs reais são recusadas e o scheduler não inicia em dev.
- Essas propriedades estão verificadas por testes e a versão local está carregada no workflow após o reinício controlado. Persistência/login ainda não foram exercitados.

## Inicialização e separação dos serviços

- Workflow consultado: `Start application`, comando `npm run dev`, estado running, porta 5000.
- Reinício exclusivo deste workflow foi concluído; logs mostram servidor Express atendendo na porta 5000.
- A configuração local distingue desenvolvimento (`npm run dev`) de publicação (build/start). Não foi chamado qualquer controle da publicação.
- Inspeção das chamadas de startup e teste estático confirmam ausência das chamadas antigas de migrations/seeds/reparos. Helpers legados não chamados ainda existem; sua simples presença não significa execução.
- A inicialização existente de autenticação chama descoberta de configuração OIDC (GET externo). O preview da página inicial também acionou a rota pública de clima. Não houve login, envio de e-mail ou escrita nesses serviços. Esses acessos de leitura foram efeitos do startup/preview e devem ser considerados em qualquer homologação futura; os testes unitários em `env -i` não os executaram.

## Pendências da homologação

- Login de identidade sintética, sessão entre requisições, logout e upload HTTP ponta a ponta permanecem BLOCKED: não houve identidade sintética autorizada nem teste de navegador desses fluxos.
- A página pública fez leituras de dados já existentes em Development; isso não constitui teste com identidade de usuário nem garante que esses dados sejam sintéticos. Nenhum usuário foi autenticado e nenhuma escrita foi feita.
- Um endpoint de documentos registrou erro ao processar resultado vazio e algumas mídias ausentes do storage simulado retornaram 404; pendência de comportamento de preview, separada da inicialização/isolamento.
- Não foi reiniciado nem acessado o workflow/publicação de produção.
