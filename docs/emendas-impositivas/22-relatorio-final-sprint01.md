# 22 — Relatório final da Sprint 0.1

**Produto:** HabitaLegis
**Instalação de referência:** Câmara Municipal de Urânia/SP
**Natureza:** saneamento arquitetural, institucional e normativo; somente documentação.
**Status final:** **BLOCKED**
**Data da consulta:** 6 de novembro de 2026.

## 1. Resumo executivo

A decisão do responsável resolve a ambiguidade central da Sprint 0: o portal de Urânia é uma instalação de cliente, não necessariamente a base universal do HabitaLegis. A solução deve ser reutilizável e comportar, no futuro, integração de Câmara e Prefeitura sem replatform imediato do sistema legislativo existente.

Foi comparada a manutenção de módulos locais (A), o serviço central multi-tenant (B) e a arquitetura híbrida (C). Recomenda-se **C**: serviço de Emendas separado, reutilizável, implantação dedicada por município/par institucional, duas organizações com autorização segregada e intercâmbio contratual por eventos/API. Isso reduz o risco de regressão no portal e não presume tenancy seguro já existente.

A proposta não está implementada, não foi aprovada como implantação, não foi testada e não prova isolamento. Permanecem pendências críticas de IAM/segregação, documentação local completa, validação jurídica, integração contábil/Audesp, auditoria global e ambiente seguro de testes. Além disso, não foi dada autorização expressa para iniciar a Sprint 1. Por esses motivos, status é **BLOCKED**, não READY nem READY_WITH_CONDITIONS.

## 2. Arquitetura analisada e recomendação

- **A — módulos locais integrados por APIs:** adequado a sistemas independentes, mas multiplica deploys, reconciliação e risco de divergência entre versões.
- **B — serviço centralizado multi-tenant:** oferece núcleo comum, mas amplia a concentração de risco e exige isolamento global comprovado; não é necessário para a primeira instalação.
- **C — híbrida:** sistema legislativo atual continua independente; o domínio de Emendas tem serviço e dados próprios, instalado isoladamente para a parceria municipal, com organizações Câmara/Prefeitura e contratos autenticados.

**Recomendação:** C. Evita converter o portal de Urânia em plataforma universal, permite reaproveitar produto em novas instalações e separa a trilha legislativa do registro de execução pertencente ao Executivo. Exige nova fronteira operacional, suporte, identidade, storage, backups e mecanismo de reconciliação; seus benefícios ainda não foram testados ou medidos.

## 3. Segregação institucional

O modelo proposto separa origem/autoria/deliberação legislativa de análise, empenho, liquidação e pagamento executivos. Membership e papel pertencem a uma organização e período; cada request, job, documento, exportação e evento verifica escopo no servidor. Leitura, edição e publicação são permissões distintas; controle é read-only; suporte não tem acesso ordinário.

**Resultado:** política conceitual definida em `16`; **isolamento operacional não comprovado**. Faltam provedor/fluxo de identidade aprovado, política de roles/membership validada pelas instituições, implementação e evidências de testes negativos contra IDOR/acesso cruzado, inclusive storage, exportações e jobs. Este bloqueio é crítico; dados reais não podem ser usados.

## 4. Integração Câmara–Prefeitura

`17` descreve envelope, versão, origem, horário, identificação institucional, idempotência, assinatura a escolher, classificação, recibos, duplicidades, conflitos, retry e conciliação; payload demonstrativo usa placeholders fictícios. O contrato distingue recibo de transporte de protocolo oficial e não atribui ao consumidor poder para editar ato alheio.

**Resultado:** contrato conceitual proposto; nenhuma API, fila, assinatura, serviço de autenticação ou integração Câmara–Prefeitura foi implementada ou ativada. Owners, aprovação dos dois Poderes, sandbox e homologação permanecem pendentes.

## 5. Situação normativa de Urânia

Fonte primária relevante localizada:

- [Documento da Emenda à Lei Orgânica nº 002/2026 hospedado pela Câmara](https://cmurania.sp.gov.br/wp-content/uploads/2026/08/Proposta-de-emenda-a-lei-organica-no-002-2026-Altera-o-ART.-7.pdf), contendo redação do art. 143-A e artigos de transição, com assinatura/registro no final do documento.
- [Diário Oficial de Urânia, edição 886, 17/09/2026](https://dosp.com.br/exibe_do.php?i=ODgwOTYx), publica o Decreto Municipal nº 089/2026, identifica a ELO 002/2026 e confirma regime de 2027 em diante e preservação de emendas aprovadas para 2026.
- [Projeto de LDO 2027, PL 054/2026, hospedado pela Câmara](https://cmurania.sp.gov.br/wp-content/uploads/2026/10/PROJETO-DE-LEI-054.2026-LDO-2027.pdf) é projeto, não prova da lei final.

A nova redação indica 1,55% da RCL do exercício anterior ao encaminhamento do projeto e metade para saúde, com vinculação a programa/ação e prazos de impedimento. Esses são **candidatos documentais a validação**, não parâmetros de sistema prontos. O Decreto 089 é de aplicação no Poder Executivo e não substitui o rito da Câmara.

Não foram certificados em conjunto: Lei Orgânica consolidada; ELO 001/2023 e regime efetivo das emendas de 2026; versão final e anexos de PPA/LDO/LOA 2026; LDO aprovada e LOA 2027 finais; Regimento Interno oficial/consolidado; RCL e rateio por mandato; todos os atos complementares. A Procuradoria/contabilidade deve confirmar texto, publicação, vigência, transição e aplicabilidade antes de configurar valores, prazos ou estados.

**Resultado:** pesquisa de fonte primária avançou; pacote normativo integral e parecer jurídico seguem **BLOCKED**.

## 6. Integração contábil e Audesp

`19` separa registro manual, importação, exportação, API e transmissão oficial. Propõe ERP do Executivo como fonte de verdade para fatos contábeis e define chaves de conciliação para dotação, empenho, liquidação, pagamento, anulação, transferência e restos a pagar. Um XSD ou arquivo público não prova que existe API, sandbox, credencial autorizada ou homologação de transmissão.

**Resultado:** plano de descoberta/validação definido; sistema contábil, fornecedor, contrato de dados, interface oficial, retorno, sandbox e conciliação não comprovados. Sem gravação/transmissão; **BLOCKED**.

## 7. Critérios de aceite

Resultado reavaliado em `21`: **10 PASS, 0 FAIL e 8 BLOCKED**, total de 18. AC-05 passou por decisão expressa de produto. AC-06 e AC-07 foram reclassificados de FAIL para BLOCKED porque a decisão remove a necessidade de tornar o portal legado multi-tenant, mas não comprova nem implementa isolamento e IAM no serviço novo. Todos os PASS dizem respeito a descobertas/artefatos dentro do escopo, não a funcionamento em produção.

**Erro aritmético detectado e preservado:** a tabela de `11` contém 9 PASS, 3 FAIL e 6 BLOCKED, enquanto o resumo de `11` e `12` dizia 8/3/7. As linhas originais não foram modificadas; o resultado auditado é calculado pelas linhas e a discrepância está detalhada em `13` e `21`.

## 8. Bloqueios resolvidos e remanescentes

**Resolvido como decisão de produto:** distinção entre HabitaLegis, instalação do cliente e portal da Câmara de Urânia; não há exigência de replatform imediato.

**Pendentes:**

- Aprovar e comprovar implementação/isolamento do serviço e política de identidade/RBAC para Câmara e Prefeitura.
- Certificar conjunto de normas por exercício, incluindo transição 2026/2027, Lei Orgânica consolidada, Regimento e orçamento final.
- Homologar ERP contábil, fluxo Audesp, transmissão/retorno e conciliação.
- Definir e testar auditoria append-only global, retenção e restauração.
- Comprovar ambiente de teste/build sem acesso ou efeitos em serviços reais.
- Obter parecer jurídico atual de aplicabilidade normativa/STF/TCESP.
- Receber autorização expressa do responsável para iniciar Sprint 1.

## 9. Riscos críticos e dependências externas

| Risco | Efeito | Gate de mitigação |
|---|---|---|
| Isolamento ou IAM inadequados | Acesso ou alteração cruzada entre Câmara e Prefeitura; exposição de dados/documentos. | Desenho aprovado e testes negativos independentes antes de qualquer dado real. |
| Norma local incompleta ou exercício errado | Quota, prazo, saúde, impedimento ou rito incorreto. | Cópias oficiais consolidadas e parecer por exercício. |
| Dado financeiro não conciliado | Valores de empenho/liquidação/pagamento inconsistentes ou falsa transparência. | ERP como fonte, homologação e reconciliação assinada. |
| Auditoria sem integridade | Não demonstrar ator, motivo, sequência ou correções. | Ledger/eventos e prova de tampering/restore. |
| Testes conectados a recursos reais | Efeitos colaterais, custo, dados alterados ou operação indevida. | Ambiente descartável, allowlist e segredo de teste antes de executar. |
| Ausência de autorização | Trabalho excede o escopo do responsável. | Aprovação expressa antes de iniciar a Sprint 1. |

Dependências: responsável do produto, patrocinadores das duas instituições, procuradorias, contabilidade/ERP, TCESP/Audesp, segurança/IAM, controle interno, transparência e responsável por dados/arquivos. Nenhuma integração foi contatada ou ativada nesta sprint.

## 10. Condições para Sprint 1 e recomendação

**Recomendação atual: não iniciar a Sprint 1.** O responsável deve primeiro autorizar expressamente o início e delimitar o repositório/ambiente do serviço. Depois, abrir somente o núcleo seguro e isolado descrito em `20`, com dados sintéticos, sem parâmetros jurídicos não validados, sem conexão a ERP/Audesp e sem alterar o portal da Câmara. Testes reais, dados oficiais, workflow legal e integração pública dependem de seus gates próprios.

## 11. Confirmação de escopo

- **Nenhum módulo existente foi alterado.**
- **Nenhuma migration ou seed foi executada.**
- **Nenhum dado de produção foi modificado ou consultado.**
- **Nenhum deploy foi realizado.**
- **Nenhuma integração externa foi ativada.**
- **Nenhuma funcionalidade da Sprint 1 foi iniciada.**
- Foram criados somente os dez documentos Markdown `13`–`22` dentro de `docs/emendas-impositivas/`; os 12 documentos originais foram preservados.
