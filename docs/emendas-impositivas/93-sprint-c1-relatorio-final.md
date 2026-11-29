# 93 — Sprint C1: relatório final

## Resultado geral: BLOCKED para operação integrada

| Critério | Resultado | Evidência |
|---|---|---|
| Contrato e validação de rascunho | PASS isolado | Schema estrito; moeda e escala explícitas; valor inteiro exato |
| Criação e edição | PASS no serviço | Estado inicial `elaboration`, edição somente de rascunho, versão otimista |
| Listagem, filtros e detalhe | PASS no serviço | Paginação, busca, filtro e escopo institucional |
| Revisões, eventos e auditoria | PASS estático | Bundle transacional preparado; histórico sem mutação física |
| Separação de município/organização | PASS nos testes | Consultas escopadas e política pura |
| Interface administrativa CRUD | BLOCKED | A tela atual é informativa; os componentes operacionais não foram ligados |
| Rotas HTTP autenticadas | BLOCKED | Sem matriz institucional aprovada; Replit Auth isoladamente não autoriza |
| PostgreSQL Development | NÃO TESTADO nesta sprint | Nenhuma consulta nem escrita foi executada |
| Migrations e seeds | NÃO EXECUTADOS | 17 tabelas existentes foram reutilizadas no código |
| TypeScript | PASS nos arquivos C1; FAIL no projeto global | 0 diagnósticos nos arquivos C1; o projeto todo retorna 363 diagnósticos fora do escopo desta sprint |
| Testes isolados | PASS | 9 testes sintéticos; nenhum acesso externo |
| Production, autenticação existente, votação e deploy | NÃO ALTERADOS | Fora do escopo e explicitamente proibidos |
| C2 | NÃO INICIADA | Sem avanço automático |

## Pendências para liberar a integração

1. Homologação institucional das ações, papéis e limites por Câmara e Prefeitura, conforme as decisões pendentes de B3-A.1.
2. Definição de como o vínculo institucional terá um papel atribuído de fonte confiável; a tabela atual de memberships não armazena esse perfil.
3. Autorização e provisionamento controlado dos registros necessários em Development: município, organizações, exercícios e autores parlamentares.
4. Depois disso, integrar as rotas e páginas ao contexto autorizado e homologar o adaptador em PostgreSQL isolado, com rollback e checks do histórico.

Não foram presumidos limites legais, percentuais, prazos, classificação de documentos ou transições institucionais.

