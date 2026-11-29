# Sprint C1.2 — Integração e testes

**Data:** 2026-11-06  
**Resultado:** Testes isolados aprovados; integração operacional permanece bloqueada.

## Fronteira de integração

- A interface usa o contrato `DraftService` para listagem, detalhe, referências, resumo, criação e atualização otimista por versão.
- O adaptador padrão rejeita explicitamente todas as operações sem contexto institucional validado; não usa `fetch`, banco, dados de demonstração ou fallback silencioso.
- A aplicação C1 e o repositório existentes não foram ligados a rotas HTTP nesta etapa, pois não há autorização institucional homologada para decidir identidade, município, organização e permissões.
- Não foram feitas consultas nem escritas no banco Development ou Production.

## Verificações

Comando de teste:

```sh
./node_modules/.bin/tsx --test client/src/pages/emendas/c1-2-ui/*.test.ts client/src/pages/emendas/c1-2-ui/*.test.tsx server/emendas/application/drafts.test.ts server/emendas/persistence/draftRepository.test.ts
```

Resultado atualizado: **45 testes aprovados** — apresentação da lista, formulário e detalhe com valores sintéticos; busca/filtros/paginação; rascunhos em memória; criação, edição versionada, conflito e validação das referências sintéticas; ausência de chamadas de rede; falha fechada fora do Development; fronteira entre perfil legislativo sintético e perfis institucional/executivo; regras C1 de domínio e persistência em testes isolados.

Build de produção: `npm run build` concluiu com sucesso. A busca pelos identificadores e avisos do sandbox nos assets de `dist/public/assets` não encontrou correspondências, confirmando que o serviço sintético não foi incluído no bundle publicado.

Verificação TypeScript global: **363 diagnósticos**, sem diagnósticos nos arquivos C1.2. A verificação global já apresentava erros em módulos existentes, incluindo rotas, comentários/documentos de eventos, comitês e páginas públicas; não foi feita refatoração desses módulos.

## Não executado

- Teste de navegador autenticado ou integração de ponta a ponta com dados institucionais.
- Operações reais de CRUD, testes contra PostgreSQL, migration, seed ou validação de permissões.
- Publicação ou acesso à Produção.
