# 21 — Matriz de aceite reavaliada na Sprint 0.1

**Regra:** PASS avalia o critério de descoberta/documentação no seu escopo; não afirma que código, integração ou produto está implementado. FAIL permanece quando o estado exigido contradiz a evidência. BLOCKED indica evidência, autorização ou homologação pendente.

| Código | Status anterior | Status atual | Evidência e justificativa | Pendências | Condição para aprovação |
|---|---|---|---|---|---|
| AC-01 — doze documentos da Sprint 0 presentes | PASS | PASS | Inventário local mostra `01` a `12`, preservados. | Nenhuma para a entrega original. | Manter originais e rastreabilidade. |
| AC-02 — arquitetura descrita com caminhos reais | PASS | PASS | Diagnóstico estático `01` e auditoria `13`; não se inferiu funcionalidade. | Nenhuma para a descoberta. | Atualizar diagnóstico se o serviço novo for aprovado e inspecionado. |
| AC-03 — fontes federais/TCESP e fronteiras | PASS | PASS | Matriz `02` registra fontes e limitações; as fontes locais aprofundadas estão em `18`. | Parecer aplicável continua AC-17. | Manter data, esfera, fonte e limites de aplicação. |
| AC-04 — normas locais certificadas por município/exercício | BLOCKED | BLOCKED | Emenda 002/2026 localizada em fonte da Câmara e citada em publicação oficial do Decreto 089/2026; documentos 2026/2027 e certificação de conjunto incompletos. | Consolidada da Lei Orgânica, Regimento certificado, regime ELO 001/2023, leis/anexos finais PPA/LDO/LOA, parecer. | Procuradorias e contabilidade assinam matriz normativa completa por exercício. |
| AC-05 — identidade produto/repositório alinhada | FAIL | PASS | Responsável confirmou que Urânia é instalação de cliente, não necessariamente base universal; produto e instalação ficam separados em `14`/`15`. | Autorização específica antes de qualquer integração com este portal. | Decisão está registrada; execução futura requer escopo autorizado. |
| AC-06 — arquitetura existente serve como base multi-tenant | FAIL | BLOCKED | O portal atual não tem isolamento institucional localizado. Decisão dispensa replatform do portal; ADR recomenda serviço separado dedicado, mas nenhuma fronteira está implementada/testada. | Aprovar e implementar limites de instalação/organização; threat model e testes cross-org para API, arquivos, jobs e exportação. | Revisão de segurança e testes isolados demonstram deny-by-default sem dependência do portal legado. |
| AC-07 — RBAC executável na identidade atual | FAIL | BLOCKED | A identidade/roles existentes não foram aprovadas como base do serviço novo; `16` define políticas, não IAM implementado. | Escolher identidade/membership, revogação, administração por organização e segregação de funções. | Duas instituições aprovam matriz; testes de autorização e revogação passam em ambiente seguro. |
| AC-08 — contabilidade/Audesp homologadas | BLOCKED | BLOCKED | Plano em `19`; documentação/XSD não equivale a serviço ou transmissão homologados. | ERP, layout, interface oficial, ambiente, contabilidade e retorno homologados. | Evidência de conciliação e homologação assinada, sem duplicidades. |
| AC-09 — auditoria imutável do ciclo | BLOCKED | BLOCKED | Contrato `17` e política RBAC descrevem a intenção; não existe log global testado do serviço. | Implementação append-only, integridade, acesso, retenção e restauração. | Testes de tampering/replay e aceite de segurança/controle interno. |
| AC-10 — verificação em ambiente sem efeitos externos | BLOCKED | BLOCKED | Não foram executados testes/build/typecheck; não houve comprovação de ambiente isolado. | Inspecionar scripts e estabelecer banco/storage descartáveis e allowlist de comandos. | Evidência de isolamento antes da primeira execução. |
| AC-11 — nenhuma operação proibida na Sprint 0 | PASS | PASS | Trabalho anterior restrito a documentação e leitura; Sprint 0.1 também não usa banco, storage ou serviços de escrita. | Continuar sob mesmas restrições até nova autorização. | Revisão de escopo confirma somente arquivos `.md` desta pasta. |
| AC-12 — nenhum módulo existente modificado | PASS | PASS | `git status` antes das novas entregas listou apenas os documentos originais; esta Sprint 0.1 adiciona somente documentos `13`–`22`. | Nenhuma para a Sprint 0.1. | Confirmar diff restrito a `docs/emendas-impositivas/`. |
| AC-13 — dados pessoais reais não consultados | PASS | PASS | Nenhuma consulta de banco ou conjunto de usuário; payload de `17` é fictício. Fontes públicas foram usadas para normas. | Não introduzir dados pessoais em exemplos/anexos. | Manter payloads e testes com dados sintéticos. |
| AC-14 — 54 RF enumerados | PASS | PASS | `03` preserva 15 LEG + 17 EXE + 14 TRA + 8 ADM = 54. | Não converter requisito em regra legal sem fonte. | Manter rastreabilidade e vincular cada requisito a norma/critério futuro. |
| AC-15 — 22 RNFs mensuráveis | PASS | PASS | `04` apresenta 22 metas e rotula SLAs como proposta, não capacidade. | Validar metas e contratos de operação futuramente. | Aceite de infra/segurança antes de compromisso de SLA. |
| AC-16 — modelo, fluxos, RBAC, transparência, integrações e roadmap | PASS | PASS | `05`–`10` e novos docs `14`–`20` entregam propostas documentais. Não se afirma implementação. | Validação institucional e jurídica por domínio. | Aprovar desenhos e gates antes do escopo correspondente. |
| AC-17 — STF/Audesp homologados no mérito | BLOCKED | BLOCKED | Fontes e limites estão registrados; sem parecer jurídico, validação de leiaute ou homologação técnica. | Procuradorias e contabilidade revisam dispositivos e interface atual. | Parecer datado por esfera/modalidade e aceite Audesp/contábil. |
| AC-18 — início da Sprint 1 autorizado | BLOCKED | BLOCKED | A especificação manda aguardar autorização expressa; nenhuma autorização de início foi dada nesta Sprint 0.1. | Autorização expressa após apresentação do relatório. | Receber aceite do responsável e delimitação de execução; não iniciar automaticamente. |

## Resultado conferido

| Status atual | Quantidade |
|---|---:|
| PASS | 10 |
| FAIL | 0 |
| BLOCKED | 8 |
| **Total** | **18** |

**Interpretação:** produto/instalação foi resolvido como decisão (AC-05). As antigas inadequações do portal não são alegadas como PASS técnico; AC-06 e AC-07 ficam BLOCKED para o serviço futuro. Os critérios de documentação com PASS não são certificados de conformidade, código ou integração. AC-18 continua bloqueado por falta de autorização expressa.

## Divergência na contagem original

Na matriz original `11-criterios-de-aceite.md`, a contagem por linha é 9 PASS, 3 FAIL e 6 BLOCKED. O resumo no rodapé e no relatório original aponta 8 PASS, 3 FAIL e 7 BLOCKED. Os 18 status item a item foram preservados, a divergência foi registrada em `13`, e esta reavaliação conta as linhas, não o resumo incorreto.
