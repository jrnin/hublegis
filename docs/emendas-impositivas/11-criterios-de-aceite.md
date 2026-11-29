# 11 — Critérios de aceite da Sprint 0

| Código | Critério | Método de verificação | Evidência | Resultado | Justificativa / ação | Responsável sugerido |
|---|---|---|---|---|---|---|
| AC-01 | Doze entregáveis Markdown presentes. | Inventariar pasta e nomes. | `01` a `12` desta pasta. | PASS | Confirmado nesta Sprint 0. | Product owner |
| AC-02 | Arquitetura descrita com caminhos reais e limites explícitos. | Busca estática de frontend/backend/schema/migrations/auth/storage/tests. | `01-diagnostico-arquitetural.md`. | PASS | Nenhum comportamento presumido sem marcação. | Tech lead |
| AC-03 | Fontes federais/TCESP e fronteiras por esfera documentadas. | Conferir fontes primárias citadas e notas de alcance. | `02-matriz-normativa.md`. | PASS | A matriz ressalva que exige validação; não é selo de conformidade. | Jurídico |
| AC-04 | Lei local certificada por município e exercício. | Obter cópias assinadas/consolidadas da ELO/Regimento/PPA/LDO/LOA e aprovação jurídica. | ELO 002/2026 é citada em Decreto 089/2026; conjunto consolidado incompleto. | BLOCKED | Completar documentação de Urânia ou fornecer município-alvo e conjunto de normas. | Procuradorias/Câmara/Prefeitura |
| AC-05 | Identidade do HabitaLegis e produto deste repositório alinhados. | Decisão documentada de produto/reposição. | Repo chama-se `rest-express`, publica Portal da Câmara de Urânia; “HabitaLegis” não localizado. | FAIL | Decidir se é outro repositório, novo produto ou módulo neste app; não migrar dados antes disso. | Sponsor/Product owner |
| AC-06 | Arquitetura multi-tenant/institucional existente serve como base segura. | Inspeção de schema, rotas, storage e pesquisas por tenant/institution. | Modelo de tenant/isolamento Câmara–Prefeitura não localizado. | FAIL | Desenhar fronteira e teste cross-tenant isoladamente antes de implementação. | Arquiteto/segurança |
| AC-07 | RBAC proposto é executável em identidade atual. | Mapear roles/claims/sessão, testar authorization. | `users.role` comenta `admin/councilor/executive`; OIDC e middleware encontrados, papéis propostos são mais granulares. | FAIL | Formalizar memberships, escopo institucional e segregação. | IAM/segurança |
| AC-08 | Contabilidade, Audesp e origem das transferências foram homologadas. | Contratos técnicos, XSD atual, fluxo de sandbox e responsáveis. | Fonte oficial XSD 2026 encontrada; nenhuma integração do módulo/ambiente homologado. | BLOCKED | Acordo com contabilidade e TCESP; definir cadência, protocolo e retornos. | Contabilidade/Audesp |
| AC-09 | Auditoria imutável cobre o ciclo completo. | Verificar design global, acesso, integridade e teste de tampering. | Auditoria localizada em Ouvidoria e versões de contratos, não comprovada universal. | BLOCKED | Desenhar ledger/event log comum e garantia append-only. | Segurança/controle interno |
| AC-10 | Arquivos de teste/build/typecheck foram executados sem efeitos externos. | Inspecionar todo script e efeitos antes de executar. | No `package.json` há testes locais e scripts E2E; não existe comando genérico `test`. Não foram executados. | BLOCKED | Não foi possível comprovar ausência universal de chamadas/efeitos externos e usuário restringiu comandos incertos; preparar sandbox não produtivo e allowlist para sprint futura. | QA/tech lead |
| AC-11 | Nenhuma migration/seed/acesso/escrita em banco, storage, produção, integração, segredo, deploy ou funcionalidade ocorreu nesta Sprint 0. | Revisão de operações realizadas e escopo de arquivos criados. | Apenas leitura de repo/fontes e gravação dos 12 Markdown nesta pasta; sem contato com DB/storage. | PASS | Conforme restrições inegociáveis. | Executor/tech lead |
| AC-12 | Nenhum módulo existente foi modificado pela Sprint 0. | Conferir conteúdo da pasta e atividade do trabalho atual. | Arquivos criados exclusivamente em `docs/emendas-impositivas/`. | PASS | Mudanças de código já existentes no workspace não foram alteradas nesta atividade. | Executor |
| AC-13 | Dados pessoais reais não foram consultados. | Rever chamadas e arquivos lidos. | Apenas fonte pública normativa e código/schema foram inspecionados, sem consulta a registros. | PASS | Adequado à minimização. | Encarregado/tech lead |
| AC-14 | Requisitos funcionais enumerados e rastreáveis. | Recontar IDs/domínios. | 15 `LEG` + 17 `EXE` + 14 `TRA` + 8 `ADM` = 54. | PASS | Critérios e dependências documentados. | Product owner |
| AC-15 | RNFs mensuráveis propostos. | Conferir IDs, metas e método de aceite. | 22 RNFs em `04`. | PASS | Metas estão rotuladas como hipóteses ainda não contratadas. | Segurança/infra |
| AC-16 | Modelo, fluxos, permissões, transparência, integrações e roadmap entregues. | Verificar documentos 05–10. | Modelo 30 entidades; 5 fluxos; papéis/ações; API proposta; 9 integrações avaliadas; 6 sprints. | PASS | Propostas distinguem capacidades localizadas de alvo futuro. | Arquitetura/Produto |
| AC-17 | Decisões STF/Audesp e seus destinatários foram homologados no mérito. | Parecer jurídico com leitura integral das decisões/novos despachos; validar leiautes e regra vigente. | Fontes oficiais e docket acessados; ADPF teve movimentação até 04/11/2026, mas não houve parecer nem homologação formal. | BLOCKED | Atualizar conteúdo jurídico antes de regra implementável. | Procuradorias/contabilidade |
| AC-18 | Início da Sprint 1 está autorizado. | Aprovação expressa do relatório e resolução dos bloqueios AC-04/05/06/07/08. | Ainda não aprovado; o próprio escopo pede aguardar. | BLOCKED | Não iniciar Sprint 1 automaticamente. | Sponsor |

## Resultado agregado

| Resultado | Quantidade |
|---|---:|
| PASS | 8 |
| FAIL | 3 |
| BLOCKED | 7 |
| **Total** | **18** |

**Aceite global: BLOCKED.** O pacote documental foi produzido, mas aprovação técnica-jurídica e compatibilidade de produto não foram demonstradas. “PASS” diz respeito ao artefato/limite da Sprint 0, não certifica o sistema em produção nem conformidade integral.
