# 23 — Validação do ambiente para a Sprint 0.2

**Resultado da Fase A:** **BLOCKED — isolamento não comprovado**  
**Decisão:** Fase B não iniciada; nenhum código, tabela, migration, autenticação ou teste com escrita foi criado/executado.  
**Escopo desta verificação:** leitura local de arquivos de configuração e código, sem conexão a serviços ou leitura de valores de segredos.

## Resumo

O workspace atual é a aplicação `rest-express` da instalação legislativa de Urânia, iniciada pelo workflow `npm run dev`. O rótulo `NODE_ENV=development`, o preview `.replit.dev` e a presença do módulo PostgreSQL não provam que banco, sessões, buckets, credenciais ou serviços externos sejam exclusivos de desenvolvimento.

Há evidência local de recursos potencialmente compartilhados: a aplicação aponta o Neon pelo `DATABASE_URL`, mantém sessões PostgreSQL na tabela `sessions` usando essa mesma conexão e o `.replit` configura um bucket Cloudflare R2 compartilhado com nome `camaraurania`. Também há um bucket configurado para Replit Object Storage. Não foi encontrada configuração que comprove que esses recursos sejam exclusivos, descartáveis ou simulados para a Sprint 0.2.

Como a Sprint exige evidência independente e proíbe contornar a falta de isolamento, a conclusão é interromper antes da Fase B. O serviço de Emendas deve ser provisionado em um projeto Replit separado ou em outro ambiente de homologação comprovadamente isolado antes de qualquer implementação.

## Itens verificados

| Verificação | Evidência não destrutiva | Resultado | Risco/pendência |
|---|---|---|---|
| Identidade do workspace | Diretório `/home/runner/workspace`; `package.json` identifica `rest-express`; branch local `main`; `.replit` configura o workflow `Start application` com `npm run dev`. O preview disponível é um domínio `.replit.dev`. | **BLOCKED para uso na Sprint 0.2** | Identifica a aplicação atual, mas não demonstra que este workspace seja um projeto independente de homologação do serviço de Emendas. O nome do pacote não constitui identidade de instalação segura. |
| Classificação do ambiente | `npm run dev` define `NODE_ENV=development`; `.replit` declara módulos `nodejs-20`, `web` e `postgresql-16`. | **BLOCKED** | `NODE_ENV`, módulos instalados e URL de preview não comprovam a separação entre desenvolvimento, homologação e produção. |
| PostgreSQL exclusivo | `server/db.ts` cria Neon HTTP a partir de `process.env.DATABASE_URL`; `drizzle.config.ts` usa o mesmo destino. O módulo PostgreSQL declarado em `.replit` não revela para qual banco aponta a aplicação. | **BLOCKED** | Sem confirmação independente do proprietário/identificador e ambiente do banco, não se pode provar que seja exclusivo, descartável ou diferente de produção. Nenhuma conexão ou consulta foi feita. |
| Storage exclusivo/simulado | `.replit` contém `[objectStorage]` com bucket configurado. Também declara variáveis `[userenv.shared]` `CLOUDFLARE_R2_ACCOUNT_ID`, `CLOUDFLARE_R2_BUCKET="camaraurania"` e provider R2. Código de licitações envia operações ao R2 autenticado. | **BLOCKED — evidência de configuração compartilhada** | Não há bucket de teste ou simulação comprovados. O nome e o escopo `shared` não permitem concluir que o recurso seja de homologação; acessar ou listar objetos seria uma operação externa proibida nesta fase. |
| Segredos exclusivos | O código espera configurações em variáveis de ambiente para banco, sessão, OIDC, storage e conectores. Não foi encontrada prova de separação por ambiente/serviço. | **BLOCKED** | Nenhum valor de segredo foi lido, exibido, copiado ou testado; sem confirmação de escopo e credenciais exclusivas, não se comprova ausência de credenciais produtivas reutilizadas. |
| Sessões independentes | `server/replitAuth.ts` usa `connect-pg-simple`, `DATABASE_URL` e tabela `sessions`; a identidade usa OIDC Replit, domínio do Repl e `SESSION_SECRET`. | **BLOCKED** | A configuração não demonstra store, domínio, chave de sessão e usuários isolados para uma aplicação de teste. O store compartilhar o destino configurado para a aplicação aumenta o risco de mistura; nenhuma sessão foi criada. |
| URLs/credenciais produtivas sem escrita | `DATABASE_URL` não diferencia o destino por código; o serviço de procurement configura Cloudflare R2 e implementa operações de escrita. O `.replit` tem valores de configuração compartilhados. | **BLOCKED** | Não há prova independente de que o destino não seja produção ou de que credenciais produtivas não sejam reutilizadas. Não foram feitas chamadas de escrita nem testes de conectividade. |
| Serviços externos isolados | Código/configuração incluem OIDC Replit, Neon, Replit Object Storage, Cloudflare R2, Resend e outros conectores já existentes no app. `.replit` lista integrações de database/object storage. | **BLOCKED** | Não há adaptadores exclusivamente locais/mock ou sandbox comprovados para a nova fundação. Nenhum serviço externo foi chamado ou ativado nesta validação. |
| Scripts de desenvolvimento/teste seguros | `package.json` define testes unitários e E2E, `db:push` (`drizzle-kit push`) e `procurement:notify` (`send-contract-notices.ts`), além de build/start. | **BLOCKED** | `db:push` pode alterar schema e o comando de notificações pode produzir efeitos externos. Os testes/E2E não foram executados nem foi provado que usam apenas dados/serviços descartáveis. Nenhum desses comandos foi iniciado. |

## Evidências que faltam para aprovar a Fase A

Fornecer comprovação administrativa e técnica, sem expor valores de segredos:

1. Projeto Replit independente para o serviço de Emendas, ou homologação formalmente identificada e sem vínculo de escrita com a aplicação de Urânia/produção.
2. Banco PostgreSQL dedicado ao ambiente, identificação do projeto/branch/instância pelo painel ou documentação administrativa, e garantia de que o URL do processo resolve apenas para esse destino.
3. Storage separado ou adaptador local simulado, sem acesso ao bucket `camaraurania` nem aos buckets da aplicação existente.
4. Segredos próprios do ambiente, com escopo restrito e credenciais de sandbox; prova de ausência de reutilização de credenciais de produção sem revelar os valores.
5. Sessões, domínio, OIDC e chave independentes para usuários sintéticos de teste; nenhum login produtivo deve ser usado.
6. Mocks/sandboxes para todos os conectores e URLs de escrita; desabilitar ou substituir conectores não necessários.
7. Revisão dos scripts que seriam executados e allowlist de comandos, confirmando que testes, migrations e notificações não podem alcançar recursos reais.
8. Responsável pelo ambiente confirma formalmente que banco, storage, sessões e conectores são exclusivos ou simulados.

## Encerramento da Fase A

- Ambiente de desenvolvimento está identificado, mas sua **isolação para esta sprint não está comprovada**.
- A presença de recursos compartilhados e a ausência de evidência sobre o destino do banco e das credenciais impedem aprovar a condição de segurança.
- **Fase B não iniciada:** nenhum serviço/pacote foi criado; nenhuma tabela foi criada; nenhuma migration, seed, login ou teste de escrita foi executado.
- Não foram acessados banco, storage, segredos, OIDC, Cloudflare, Neon, Resend ou outros serviços externos.
- Não foram alterados módulos existentes, autenticação, sessões, configurações, workflows, dados ou deployment.
- Somente este relatório Markdown foi criado nesta Sprint 0.2.

**Status final da Fase A: BLOCKED.** Não contornar as pendências. Após provisionar e comprovar o ambiente isolado, revalidar a Fase A do início; a Fase B permanece não autorizada até então.
