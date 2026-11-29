# Diagnóstico estático — incremento de TypeScript
## Sprint C1.1

**Data da comparação:** 06/11/2026  
**Linha de base documentada:** 362 diagnósticos  
**Estado atual observado:** 363 diagnósticos

## Resultado

O incremento líquido de um diagnóstico **não foi causado pela Sprint C1 nem pela C1.1**. O diagnóstico novo em relação à linha de base está em `server/replitAuth.ts(93,20)`, arquivo alterado na correção anterior de autenticação B3-B.5.

O tipo `ProvisionedAuthUser` exige `email: string`. A função usada como `findByEmail`, `storage.getUserByEmail(email)`, pode retornar usuário com `email: string | null`. A incompatibilidade é de nulabilidade e impede atribuir o resultado ao contrato mais estrito esperado pela resolução de usuário provisionado.

## Evidências estáticas

- Linha de base: `generated-artifacts/emendas-b2b2/typescript-baseline.txt` — 362 diagnósticos.
- Execução de comparação: `./node_modules/.bin/tsc --noEmit --incremental false --pretty false` — saída 2, 363 diagnósticos.
- Novo diagnóstico reportado: `TS2322` na chamada a `resolveProvisionedReplitUser` em `server/replitAuth.ts`, cujo callback retorna o resultado nullable de `storage.getUserByEmail`.
- Os arquivos da Sprint C1 em `server/emendas/application/` e `server/emendas/persistence/draftRepository.ts` não apresentam diagnósticos.
- A C1.1 alterou somente documentos e este relatório; não alterou TypeScript.

As assinaturas de diversos diagnósticos legados mudaram de forma por alterações anteriores nos tipos inferidos do schema e por deslocamento de linhas; a comparação de contagem por si só não prova que todos os outros diagnósticos permaneçam idênticos. O incremento líquido identificado acima está na autenticação, anterior e independente da C1.

## Limite desta verificação

Foi feita somente análise estática. Nenhum código de autenticação foi alterado nesta C1.1 e nenhum login, OIDC, banco ou serviço foi acessado. A correção do diagnóstico deve ser avaliada em trabalho separado, respeitando as restrições de autenticação e a homologação correspondente.

