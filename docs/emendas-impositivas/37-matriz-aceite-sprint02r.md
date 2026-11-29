# 37 — Matriz de aceite da Sprint 0.2R

**Critério:** evidência estática/documental desta revisão; PASS não declara implementação nem autorização de uso em produção.

| ID | Critério | Status | Evidência | Pendência/condição |
|---|---|---|---|---|
| AC-01 | Arquitetura modular definida. | PASS | Desenho proposto em `32` e `33`, compatível com exemplos de domínios separados. | Não implementado; autorização e Fase A aprovadas antes do código. |
| AC-02 | Compatibilidade com o projeto atual comprovada. | BLOCKED | Stack e padrões modulares foram identificados; identidade/sessão é dual e registro/schema central. Nenhum build ou teste de integração seguro foi executado. | Comprovar ambiente de desenvolvimento isolado e validar integração do módulo nele. |
| AC-03 | Modelo Câmara–Prefeitura documentado. | PASS | Organizações, município, owners, responsabilidades e limites constam em `32`–`35`. | Validação formal pelos representantes das duas organizações. |
| AC-04 | Estratégia de autenticação definida. | PASS | `35` propõe reutilizar identidade existente sem duplicar conta, normalizar OIDC/sessão e usar memberships do módulo. | Aprovação de IAM, usuários externos e revogação; nenhuma autenticação foi alterada. |
| AC-05 | Estratégia RBAC definida. | PASS | `35` especifica papéis candidatos, permissões, deny-by-default e enforcement backend. | Aprovação institucional e testes com usuários sintéticos em ambiente isolado. |
| AC-06 | Plano de migrations definido. | PASS | `36` define abordagem aditiva, sequência, compatibilidade e gates. | Banco alvo e sequência aplicada não foram comprovados; migrations não foram criadas/executadas. |
| AC-07 | Ambiente isolado comprovado antes de escrita. | BLOCKED | Relatório `23` mostra `DATABASE_URL` sem destino verificado, sessões no mesmo store e bucket R2 compartilhado; nenhum recurso separado foi comprovado. | Provar DB, storage, sessões, segredos e conectores de teste exclusivos ou simulados. |
| AC-08 | Ausência de alterações não autorizadas. | PASS | `git status` antes da documentação estava limpo; nesta Sprint 0.2R foram criados apenas documentos `32`–`38`. | Manter alterações dentro de `docs/emendas-impositivas/` enquanto o bloqueio persistir. |
| AC-09 | Testes executados somente quando seguros. | PASS | Nenhum teste, build, migration ou comando com efeitos foi executado porque isolamento não está comprovado. | Fazer allowlist de scripts e executar somente após Fase A PASS. |
| AC-10 | Relatório final com evidências. | PASS | `38` relaciona evidências, bloqueios, decisões e atividades não realizadas. | Reavaliar quando o ambiente mudar. |

## Resultado

| Status | Quantidade |
|---|---:|
| PASS | 8 |
| FAIL | 0 |
| BLOCKED | 2 |
| **Total** | **10** |

**Resultado global da Sprint 0.2R: BLOCKED.** AC-02 e AC-07 são bloqueios de execução. A adequação do desenho não contorna a necessidade de isolamento real.
