# Sprint C1.4 — Cadastro legislativo de emendas

**Data:** 10/11/2026  
**Ambiente:** Development (`heliumdb`)  
**Production:** não consultada, alterada ou publicada.

## Conferência do schema

Na tabela `public.emendas_amendments`, antes da migration:

| Requisito | Estado anterior |
|---|---|
| Exercício | `exercise_year` já existia; a referência é `emendas_exercises`. |
| Parlamentar/vereador | Já era representado por `emendas_amendment_authors` e `emendas_authors`. |
| Código da emenda | `number` já existia; a interface o apresenta como código. |
| Esfera | Não existia. |
| Órgão processador | Não existia como campo/catálogo. |
| Objeto | Existia apenas como `emendas_allocations.description`, não como campo da emenda. |
| Situação de negócio | `status` existia, mas era o estado técnico interno, restrito por uma lista fixa. |

As tabelas e relações verificadas estavam sem registros. A migration aditiva
incluiu `sphere_id`, `processing_organization_id`, `situation_id` e `object` em
`emendas_amendments`; adicionou `is_active` aos cadastros de exercício e autores;
e criou catálogos relacionados por ID para esfera, órgão processador e situação.
O `status` técnico continua separado da situação administrável.

Foram inicializados o escopo conhecido da Câmara Municipal de Urânia, o exercício
2026 e os valores informados pelo usuário:

- Esferas: Estadual, Federal e Municipal.
- Órgãos processadores: Saúde e Educação.
- Situações: Aguardando Análise Técnica e Emissão da Autorização.

Depois da migration, a consulta de verificação confirmou as quatro colunas
obrigatórias e as sete opções iniciais ativas. A tabela de emendas continua com
zero registros.

## Aplicação

- O cadastro administrativo está disponível em `/emendas`.
- O formulário tem três etapas: identificação, classificação e objeto/revisão,
  com indicador de progresso em 33%, 67% e 100%.
- `/emendas/configuracoes` permite criar, editar, ordenar, ativar e desativar
  exercícios, parlamentares, esferas, órgãos processadores e situações.
- As opções referenciadas são desativadas, não apagadas fisicamente, para manter
  o histórico consistente.
- Os endpoints exigem autenticação existente e perfil `admin`; fora de
  Development, as rotas deste slice não são registradas.
- A lista de Parlamentares também mostra usuários ativos com perfil Vereador.
  Ao vincular, o cadastro de Emendas guarda o ID do usuário; não altera perfil
  nem permissões. Se a conta for removida, o vínculo é limpo e o nome histórico
  permanece no cadastro de autoria.
- Criação e edição de emenda geram revisão imutável e evento de auditoria.
- Não foram implementadas permissões para vereador, equipe técnica ou Prefeitura;
  esta etapa concede apenas as operações administrativas solicitadas.

## Verificação

- Migration executada em transação com `ALLOW_DEV_SCHEMA_CHANGES=explicit`
  somente no comando, usando os guardas de Development.
- Migration complementar do vínculo de vereadores aplicada e conferida em
  `heliumdb`; não alterou linhas da tabela `users`.
- `npm run build`: aprovado.
- Testes do módulo/domínio/persistência executados: 45 aprovados.
- TypeScript global: 363 diagnósticos, sem novos diagnósticos no módulo; há um
  erro de tipagem preexistente em `client/src/App.tsx` na rota de login.
- A interface autenticada não foi visualmente verificada porque a captura do
  navegador não possui sessão de login. O login existente não foi contornado.
