# Plano de implementação após aprovação institucional
## Emendas Impositivas — sequência condicionada

**Estado:** plano preparatório; nenhuma aprovação ou autorização técnica implícita. C1.1 não ativa o CRUD nem inicia C2.

## Condições de entrada

1. Receber os formulários independentes preenchidos e aprovados pela Câmara e pela Prefeitura, dentro de suas competências.
2. Conferir referências oficiais, autoridades, datas, versões da matriz e assinatura/ato de delegação.
3. Resolver ou manter explicitamente bloqueada cada divergência compartilhada.
4. Obter aprovação separada para qualquer intervenção técnica que envolva gravação em Development, migração, provisionamento de dados, habilitação de rotas ou publicação.

## Etapas

| Etapa | Trabalho após autorização | Verificação / bloqueio |
|---|---|---|
| 0. Homologar decisões | Consolidar permissões aprovadas por perfil, ação, estado, organização, município e classificação | Divergência ou escopo incompleto permanece negado |
| 1. Confirmar identidade institucional | Definir fonte confiável de papéis e memberships, vigência, delegação, revogação e recertificação | Login Replit ou papel global não prova autoridade institucional |
| 2. Definir dados de referência | Confirmar fonte e responsável para município, organizações, exercícios, autores e unidades/beneficiários | Não criar dados reais ou vínculos automaticamente |
| 3. Autorizar e preparar Development | Confirmar novamente o banco Development e autorizar separadamente dados sintéticos ou provisionamento mínimo | Sem autorização explícita: somente testes em memória/fakes, sem escrita no banco |
| 4. Integrar aplicação e persistência | Conectar serviço e repositório a rotas privadas; mapear campos e snapshots; não criar permissões além das homologadas | Sem rotas públicas; escopo de organização aplicado a cada leitura/escrita |
| 5. Integrar interface | Habilitar lista, busca, filtros, formulário de rascunho, detalhe e histórico somente para contexto autorizado | Sem fallback para admin global; mensagens de bloqueio claras |
| 6. Testar isoladamente | Testar autorização positiva/negativa, segregação entre Câmara/Prefeitura, concorrência, versionamento e trilha | Testes sintéticos primeiro; persistência transacional com rollback apenas se autorizada |
| 7. Homologar operação | Executar roteiro com contas e papéis autorizados em ambiente aprovado; verificar logs e dados | Sem login real ou dados reais sem autorização específica |
| 8. Aprovar publicação | Revisar pendências e obter autorização de deploy/publicação separada | C1.1 não autoriza Production nem deploy |

## Matriz mínima de testes

- Usuário sem identidade, vínculo, vínculo vencido ou suspenso: negado.
- Membership de outra organização/município ou contexto não selecionado: negado.
- Papel sem regra explícita para ação/estado/classe: negado.
- Câmara tentando gravar análise/execução executiva: negado.
- Prefeitura tentando editar autoria ou ato legislativo: negado.
- Documento restrito ou não aprovado: não público.
- Edição concorrente de rascunho: conflito de versão sem perder revisão.
- Falha em evento/auditoria: transação integral revertida, sem alteração parcial.
- Histórico: INSERT permitido apenas conforme política; UPDATE/DELETE/TRUNCATE não usados.

## Critérios de liberação

Uma etapa só avança quando seus critérios e evidências estão registrados. Aprovação institucional da matriz não equivale a autorização para migration, seed, teste com escrita, produção ou deploy. Não iniciar C2 automaticamente.

