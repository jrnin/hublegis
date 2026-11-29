# 34 — Plano de isolamento do desenvolvimento

**Status atual:** **BLOCKED** — relatório `23-sprint02-validacao-ambiente.md`.
**Objetivo:** tornar verificável que desenvolvimento e testes não alcançam produção, mesmo mantendo o código no Replit existente.

## Estado observado

| Recurso | Evidência atual | Situação para desenvolvimento |
|---|---|---|
| Aplicação | `rest-express`, workflow `npm run dev`, `NODE_ENV=development`; `.replit.dev` no preview. | Identifica modo de execução, não destino nem isolamento dos recursos. |
| PostgreSQL | Código usa `DATABASE_URL` com Neon HTTP e o mesmo destino para configuração Drizzle/sessão. Não há identificação de database/branch dev exclusivo verificada. | **BLOCKED.** Não ler ou testar secret para deduzir o destino nesta sprint. |
| Sessões | `connect-pg-simple` usa `DATABASE_URL` e tabela `sessions`; domínio e `SESSION_SECRET` configurados por ambiente. | **BLOCKED.** Não comprovada separação dos usuários/sessões de produção. |
| Object Storage | `.replit` declara bucket de Replit Object Storage; serviço usa integração do Replit. | **BLOCKED.** Não há evidência de bucket isolado/simulado para o módulo. |
| Cloudflare R2 | Configuração shared aponta para o bucket `camaraurania`; código tem operações de upload e remoção. | **BLOCKED.** Não usar esse bucket em testes; não chamar, listar ou alterar objetos. |
| Segredos | Código depende de valores de conexão, sessão e provedores. O escopo por ambiente/serviço não foi provado. | **BLOCKED.** Não revelar, copiar ou testar valores; solicitar confirmação de configuração pelo dono do ambiente. |
| OIDC e conectores | OIDC Replit e conectores Cloudflare/Neon/Resend aparecem no projeto. | **BLOCKED.** Sem sandbox/mock isolado confirmado. |
| Scripts | `db:push` pode alterar schema; `procurement:notify` é um sender; há comandos E2E. | **BLOCKED.** Não executar até haver allowlist e recursos descartáveis provados. |

## Configuração-alvo requerida

1. Preservar um workflow `npm run dev`, sem deploy/produção, mas configurar explicitamente destino de desenvolvimento isolado no Replit Secrets/secrets flow.
2. Obter aprovação administrativa para banco dev exclusivo ou branch descartável. Confirmar identidade do database/branch sem revelar URL/token; definir proteção para falhar fechado se alvo não for de desenvolvimento.
3. Usar bucket R2 e Replit Object Storage exclusivamente de desenvolvimento, ou adapter fake/local que não permita fallback para o bucket compartilhado.
4. Separar `SESSION_SECRET`, callback/domínio OIDC e store de sessões; usar contas de teste sintéticas e fluxo permitido pelo responsável do workspace.
5. Desabilitar conectores de escrita (e-mail, R2, APIs) por padrão; injetar fakes em teste; permitir sandbox somente após autorização.
6. Identificar e bloquear URLs de produção em configuração dev. Não usar `NODE_ENV` como única trava.
7. Rever scripts para que migrations e testes recusem ausência de marcador independente do ambiente e alvo confirmado; bloquear comandos de envio e produção.
8. Registrar evidência de configuração em painel/documento sem valores de segredos. Não consultar a infraestrutura apenas para “ver se responde”.

## Protocolo seguro de revalidação

- **Pré-condição:** o responsável/provisionador confirma recursos exclusivos e autoria dos destinos; nenhuma credencial é colada no chat.
- **Análise estática:** inspecionar allowlist de env names e guardas, nunca valores, confirmar nenhum endereço produtivo hardcoded.
- **Banco:** somente depois da confirmação administrativa, executar uma verificação read-only aprovada que identifique o alvo não sensível. Não fazer SELECT de dados de negócio. Escrita apenas em banco descartável, após gate e consentimento explícitos.
- **Storage/sessão/conectores:** preferir mocks; se houver sandbox, validar pelo identificador não secreto e sem listar dados ou gravar objetos até gate.
- **Testes:** cada comando recebe env de teste isolado; executar primeiro unit tests sem dependências; depois integration/security apenas no recurso descartável confirmado.
- **Falha de qualquer guarda:** interromper, não tentar outro URL/secret, manter a Fase B bloqueada e registrar evidência redigida.

## Critério para desbloquear

Fase A só passa quando há evidência independente de PostgreSQL, storage, sessão, segredos e conectores de teste isolados, scripts revisados e declaração do responsável pelo ambiente. O workspace atual continua **BLOCKED**; a decisão 0.2R de manter o monólito não remove nenhuma dessas condições.
