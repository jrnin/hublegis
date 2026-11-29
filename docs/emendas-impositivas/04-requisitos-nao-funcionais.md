# 04 — Requisitos não funcionais

**Total: 22 RNF.** Metas abaixo são requisitos propostos para aceitação do produto, não capacidades comprovadas do projeto atual nem SLA contratado. Validar carga, retenção e RTO/RPO com infraestrutura antes de assumir compromisso.

| ID | Requisito mensurável | Verificação / aceite |
|---|---|---|
| RNF-01 Segurança | TLS em trânsito; sessão segura/HTTP-only/SameSite; CSRF conforme mecanismo; proteção contra XSS, injection e IDOR; nenhuma credencial em código/log/cliente. | Revisão de configuração + testes negativos de autenticação/CSRF/IDOR; scan de dependências apenas fora da Sprint 0. |
| RNF-02 LGPD | Inventário de cada dado pessoal com finalidade, base legal, controlador, categoria, retenção, perfil autorizado e saída pública. | 100% dos campos pessoais do módulo mapeados antes do aceite; revisão por encarregado e jurídico. |
| RNF-03 Multi-tenancy | Cada raiz de dado tem tenant obrigatório; todo query, FK, arquivo e exportação verifica tenant no backend. Sem tenant do contexto, negar. | Teste automatizado para leitura/escrita cruzada em todas as rotas e jobs: zero fuga; tenant não confiado do body/query. |
| RNF-04 Segregação institucional | Escopo Câmara/Prefeitura/unidade explícito com competência distinta; compartilhamento controlado, sem permissão implícita entre Poderes. | Matriz autorizada aprovada pelas duas instituições; testes de crossover de ação/documento. |
| RNF-05 Autenticação | Identidade por usuário individual, sessão revogável, expiração e MFA quando exigido; contas de serviço separadas. | Teste de login/logout/expiração/revogação; política de MFA/identity provider aprovada antes de pilotar. |
| RNF-06 RBAC | Autorização server-side por ação, tenant, instituição, unidade, exercício e estado; princípio do menor privilégio. | Matriz de permissões testada para cada ação sensível; negar por padrão. |
| RNF-07 Auditoria append-only | Registrar ator, entidade, evento, hora UTC, request/correlation ID, antes/depois com dados minimizados e origem. Alterações/cancelamentos são eventos compensatórios. | Atores operacionais não podem alterar/apagar log; prova de auditoria do acesso e integridade/hash, teste de tentativa de violação. |
| RNF-08 Integridade referencial | FK composta inclui tenant/escopo relevante; deletar logicamente entidades referenciadas, preservando vínculos financeiros. | Teste de cross-tenant FK, transição inválida e exclusão física negada em dado consolidado. |
| RNF-09 Concorrência | Gravações usam versão/lock otimista, transação ou bloqueio adequado; tela nunca substitui silenciosamente versão mais recente. | Em duas alterações concorrentes, uma recebe conflito e o dado persistido não é perdido; teste repetível. |
| RNF-10 Idempotência | Toda ingestão ou remessa usa chave por origem + tenant + exercício + identificador do evento e protege contra replay. | Reenvio de evento idêntico produz exatamente uma movimentação; conflito de conteúdo diferente fica em fila de conciliação. |
| RNF-11 Integridade financeira | Valores `NUMERIC(p,s)` e moeda explícita; cálculos de saldo auditáveis em transação; importações não sobrescrevem movimento consolidado. | Testes de precision, centavos, limite, rollback, pagamento parcial, anulação e conciliador. |
| RNF-12 Disponibilidade | Meta inicial proposta 99,5%/mês para leitura, excluída manutenção aprovada e dependências; não prometer antes de observabilidade e contratação. | Medir SLI uptime/error budget; documentação de manutenção e incidentes. |
| RNF-13 Desempenho | Meta inicial: p95 ≤ 800 ms para listagens paginadas, p95 ≤ 1,5 s detalhe sem arquivo, sob 50 req/s e dataset sintético de homologação. | Teste de carga isolado/ambiente de homologação, com métrica de consulta e sem transação real. Revisar se infraestrutura não suportar. |
| RNF-14 Paginação | Toda listagem/relatório online limita page size ≤ 100, ordenação estável e cursor/chave composta quando necessário; exportação grande é job segregado. | Testar acesso a páginas profundas, determinismo, filtro e totalizador. |
| RNF-15 Acessibilidade | WCAG 2.2 AA como objetivo: teclado, foco, labels, semântica, contraste e status não apenas por cor. | Scanner automatizado + validação manual por teclado/leitor de tela e tabela de violações críticas zeradas. |
| RNF-16 Responsividade | Fluxos críticos funcionam a partir de 360 CSS px, 200% zoom e desktop sem conteúdo/ação inacessível. | Matriz 360/768/1280 px; anexar evidência da homologação. |
| RNF-17 Observabilidade | Logs estruturados com request ID, tenant mascarado, métrica por fluxo e alerta; sem PII/segredos; relógio sincronizado. | Verificar retenção/acesso, filtros e alertas de erros/atraso de sincronização. |
| RNF-18 Retenção documental | Tabela de classificação e prazos por espécie documental/ato, compatível com arquivo público e sigilo; descarte formal e auditado. | Parecer arquivístico/jurídico e teste de retenção/hold antes de expurgo; não configurar prazo genérico no MVP. |
| RNF-19 Backup/recuperação | Meta inicial RPO ≤ 1 hora e RTO ≤ 4 horas sujeita a contrato/capacidade. Backups criptografados, cópias segregadas e restauração testada. | Simulado trimestral em cópia isolada; evidência de integridade/tempo; confirmar suporte e custo antes de compromisso. |
| RNF-20 Gestão de erros | Erros com código/correlation ID e mensagem segura; nenhum sucesso presumido diante de resposta externa ambígua. | Testar timeout após envio, falha parcial e retry; operador reconcilia sem duplicar. |
| RNF-21 Exportação segura | CSV neutraliza fórmula, XLS/JSON usa autorização, escopo, trilha, expiração e cota; arquivos restritos não usam URL pública. | Testes de CSV injection, expiração, acesso cruzado, download de público e logs. |
| RNF-22 Proteção contra exposição | A resposta pública é construída por allowlist de campos; anonimização, sanitização e documentos validados no backend; `nosniff` e política cache por classificação. | Snapshot de esquema público e testes automatizados que falham se qualquer atributo privado surgir. |

## Capacidades que exigem prova antes de desenho definitivo

- Comportamento de sessão ativa e política institucional; dois caminhos aparecem na inspeção.
- Isolamento multi-tenant que hoje não foi localizado.
- RPO/RTO, janela de manutenção, tamanho de base e disponibilidade contratada.
- Política municipal de gestão documental e temporalidade.
- XSD atual do Audesp e fila/retorno oficial em ambiente autorizado.
- Documentos de parceria pública e configurações de acesso do repositório atual.

Não executar ensaios de carga, security scan, alterações em ambiente, storage real, migration ou integração nesta Sprint 0.
