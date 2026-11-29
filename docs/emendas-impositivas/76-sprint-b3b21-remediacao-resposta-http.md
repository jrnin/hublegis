# 76 — B3-B.2.1: remediação da resposta HTTP de cadastro

## Diagnóstico pontual

O endpoint `POST /api/register` gerava um token de verificação e chamava o serviço de e-mail. Em Development, além da resposta normal, devolvia um objeto `debug` com `verificationToken` e `verificationUrl` com o mesmo token na query string. O fluxo de produção já retornava apenas `success` e `message`. Não foi encontrado consumidor em `client/src` que chamasse `/api/register` ou dependesse desses campos; a página de verificação manual é independente.

## Correção

- O endpoint agora usa o mesmo formato mínimo de resposta em todos os ambientes: HTTP 201 e `{ success, message }`.
- A mensagem não expõe detalhes de ambiente, endereço/link, credencial, token, código nem resultado interno de envio.
- O token continua sendo criado/armazenado como antes e enviado internamente ao serviço legítimo de verificação por e-mail.
- O envio usa uma função injetável para permitir simular sucesso/falha nos testes sem invocar provedor externo.
- Em caso de falha do envio, o handler mantém o comportamento existente de retornar o contrato de sucesso de cadastro sem expor segredo ou informação interna; o resultado de entrega permanece em logs genéricos e não é incluído no JSON.
- Respostas de validação/erro permanecem sem campos de depuração; nenhuma alteração na geração, expiração ou validação do token.

Não houve mudança no callback OIDC, sessões/cookies, banco, schema, usuário real, serviço de e-mail ou outro módulo.
