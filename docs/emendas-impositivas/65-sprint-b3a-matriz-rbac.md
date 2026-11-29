# 65 — Matriz RBAC proposta (sem grants ativos)

**Status: proposta para homologação funcional.** A implementação não contém concessões padrão. As ações abaixo são exemplos de categorias para uma futura configuração aprovada; não são permissões atualmente concedidas.

| Perfil conceitual | Escopo institucional esperado | Ações a deliberar | Situação nesta sprint |
|---|---|---|---|
| Administrador institucional | Organização explicitamente vinculada | gestão institucional conforme delegação formal | Sem grants |
| Gestor legislativo | Câmara selecionada | gestão legislativa conforme delegação formal | Sem grants |
| Parlamentar | Câmara selecionada e autoria/atribuição a deliberar | consulta e atos parlamentares conforme regras aprovadas | Sem grants |
| Equipe técnica legislativa | Câmara selecionada | instrução e operação técnica conforme delegação | Sem grants |
| Gestor executivo | Prefeitura selecionada | recebimento e gestão executiva conforme delegação | Sem grants |
| Equipe técnica executiva | Prefeitura selecionada | análise técnica executiva conforme delegação | Sem grants |
| Controle interno | Organização e município autorizados | leitura, auditoria e controles a deliberar | Sem grants |
| Consulta institucional | Organização selecionada | consulta institucional a deliberar | Sem grants |
| Consulta pública | Somente recurso/publicação autorizados | leitura pública a deliberar | Sem grants |

## Regras técnicas implementadas

1. Autenticação não é inferida pelo papel; identidade precisa estar marcada como autenticada por camada externa confiável.
2. Vínculo deve pertencer à identidade e organização explicitamente selecionadas, estar ativo e vigente no instante avaliado.
3. Organização precisa pertencer ao município selecionado; município e organização do recurso devem coincidir com o contexto.
4. Uma regra explícita deve casar papel, tipo de recurso e ação.
5. `allowedStates` e `allowedOrganizationKinds` restringem a regra quando configurados. Nenhum estado ou tipo ganha acesso especial sem configuração.
6. Motivos de negação são codificados. A decisão não é persistida nesta fase.
7. Nenhum privilégio deriva de administrador global, nome de papel ou de outro vínculo do mesmo usuário.

## Decisões funcionais ainda necessárias

Homologar ações concretas, atribuição e revogação de papéis, limites de cada perfil, acesso do controle interno, regras de autoria parlamentar, leitura pública e se determinadas permissões dependem de estado. Não preencher esses valores sem decisão da Câmara. Depois de aprovados, chamadores poderão fornecer um mapa explícito às políticas puras; integração com rotas é uma fase separada.
