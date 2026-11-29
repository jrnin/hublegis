# 19 — Plano de integração contábil e Audesp

**Status:** planejamento de descoberta; nenhuma integração foi criada ou ativada.
**Conclusão:** necessidade de conciliar dados foi identificada; canal técnico de transmissão e homologação não foram comprovados. XSD público, quando disponível, é especificação de arquivo e não evidência de API, autorização ou sandbox.

## Fontes de verdade

| Fato | Fonte responsável | Papel proposto do serviço de Emendas |
|---|---|---|
| Proposição, autoria e deliberação | Sistema/ato oficial do Legislativo | Receber referência assinada/protocolada; preservar identificador, versão e documento fonte. |
| Orçamento, dotação e programação | LOA e sistema autorizado da Prefeitura/contabilidade | Registrar referência e versão; validar código/exercício contra catálogo autorizado. |
| Empenho, liquidação, pagamento, estorno e restos a pagar | Sistema contábil oficial do Executivo e respectivos comprovantes | Importar/receber e reconciliar fatos; não criar, ordenar ou substituir lançamento do ERP. |
| Instrumento, transferência e recebimento | Sistema oficial do ente/plataforma pertinente | Guardar origem, protocolo e estado conciliado; separar orçamento municipal de recursos de outra esfera. |
| Execução física e prestação | Órgão/beneficiário competente, atos e evidências | Guardar meta, versão, atesto e anexos classificados; separar declaração manual de conferência independente. |
| Publicação/transmissão Audesp | TCESP e usuários oficiais autorizados | Preparar dados/arquivos apenas no formato oficialmente orientado; registrar retorno/protocolo após homologação. |

## Formas de integração (ordem de descoberta)

1. **Registro manual autorizado:** campo de referência ao ato/lançamento, comprovante anexado e identificação do responsável. Indicar que é manual, não conciliado.
2. **Importação CSV/XLSX:** somente layout validado pela contabilidade, arquivo verificado, prévia de mapeamento, duplicidade/conflito em quarentena, confirmação explícita e log de lote. Não substituir fatos consolidados.
3. **Exportação para análise:** geração de arquivo com versão/esquema aprovado. Exportar não significa transmissão nem cumprimento de obrigação oficial.
4. **API do sistema contábil:** apenas se fornecedor e Município entregarem documentação, ambiente autorizado, escopos, autenticação, quota e protocolo; leitura deve preceder qualquer escrita.
5. **Conciliação com retorno oficial:** comparar período, exercício, código de aplicação, fonte, número contábil, valor/data e referência de origem. Diferenças geram fila humana.
6. **Transmissão oficial Audesp:** só após provar canal, credencial e autoridade, layout e regras vigentes, ambiente de homologação e aceite documentado da contabilidade/TCESP. Não pressupor API, transmissão automatizada nem sandbox pública.

## Modelo canônico proposto

Evento financeiro imutável de referência: `event_id`, `installation_id`, `organization_id`, `exercise`, `source_system`, `source_record_id`, `event_type`, `occurred_at`, `received_at`, `classification`, `currency`, `amount_decimal`, `budget_action_ref`, `funding_source_ref`, `amendment_ref`, `counterparty_ref` minimizado, `document_ref`, `schema_version`, `idempotency_key`, `reconciliation_status`, `reconciled_at`, `reconciliation_actor` e `correlation_id`.

Tipos financeiros distintos: dotação/autorização, empenho, liquidação, pagamento, anulação, estorno/devolução, restos a pagar e transferência/recebimento. Ordem de pagamento não equivale a pagamento. Saldo é projeção derivada de movimentos válidos; não sobregravar o total em campo manual.

Valores `NUMERIC`/decimal e moeda explícita; datas de evento e recebimento não se confundem; documentos têm classe, hash e versão. IDs de fonte preservados; conta bancária completa ou credencial não entram no modelo canônico.

## Chaves e conciliação

- Deduplicação por `installation + source_system + exercise + source_record_id + event_type`, complementada por idempotency key do emissor.
- Correlação por `amendment_ref` e `budget_action_ref`; empenho, liquidação e pagamento ligados por chaves oficiais da origem e documento.
- Comparar identidade do ente, exercício, ação/dotação, fonte/código de aplicação, número contábil, valor, data, estado, referência de instrumento e comprovante.
- “Conciliado” exige origem verificável e regras aprovadas. “Importado” significa somente que o arquivo/lote foi recebido. “Manual” identifica lançamento por usuário. Nenhum deles é apresentado ao público como confirmação oficial sem validação.
- Eventos conflitantes não sobrescrevem originais; geram caso com valores de ambas as fontes, operador, justificativa e decisão.
- Correções financeiras são contraeventos referenciando o original; importação repetida não duplica saldo.
- Relatórios públicos exibem fonte, estado de reconciliação, data de corte, fórmula e lacunas. Dados não conciliados não se misturam silenciosamente ao total confirmado.

## Plano de homologação a aprovar

1. Nomear o sistema contábil e seu proprietário técnico, órgão de origem e responsável pela contabilidade.
2. Obter documentação do ERP, layout de exportação/importação, contrato, autenticação, limites e calendário de atualização.
3. Obter instrução Audesp vigente, XSD versionado e retorno/rejeição aplicável às emendas; verificar comunicados e prazos diretamente no TCESP.
4. Definir em ambiente não produtivo o conjunto sintético de dotação, empenho, liquidação, pagamento, anulação e duplicidade, aprovado pela contabilidade.
5. Validar cálculo decimal, idempotência, reprocessamento, concorrência, rollback e confronto com totais do sistema fonte.
6. Registrar aceite nominal da contabilidade, suporte do fornecedor e responsável Audesp; não usar dado real até autorização formal.

## Pendências externas

- Entidade/fornecedor e versão do ERP da Prefeitura.
- Layout, autenticação, protocolo, recibo e cronograma de importação.
- Confirmação do fluxo Audesp aplicável, existência ou não de interface/Sandbox e responsabilidade pela transmissão.
- Aprovação de contabilidade, controle interno, jurídico, segurança e política de arquivos.
- Contrato, ambiente de teste e segredo de serviço em secret manager; não solicitar nem armazenar credenciais na documentação.

Até conclusão dessas etapas, status de integração contábil e Audesp: **BLOCKED; desenho e dados fictícios não contam como homologação**.
