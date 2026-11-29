# 06 — Fluxos institucionais

São desenhos de domínio propostos; transições e prazos reais devem ser configurados a partir da norma local/transferência correspondente. Nenhum fluxo autoriza pular controle apenas porque a programação é “impositiva”.

## A — Emenda municipal

```mermaid
flowchart LR
  A[Rascunho e autoria] --> B[Protocolo legislativo]
  B --> C[Análise prévia]
  C -->|Diligência| B
  C --> D[Tramitação e parecer]
  D --> E{Deliberação válida?}
  E -->|Não| R[Rejeitada/retirada conforme rito]
  E -->|Sim| F[Versão aprovada]
  F --> G[Dotação/LOA conciliada]
  G --> H[Encaminhamento e protocolo no Executivo]
  H --> I[Recebimento executivo]
  I --> J[Plano e avaliação técnica/jurídica]
  J --> K{Viável?}
  K -->|Não| L[Impedimento motivado]
  L --> M[Comunicação e saneamento]
  M --> J
  M -->|Impossível / ato competente| N[Decisão e possível remanejamento autorizado]
  K -->|Sim| O[Execução orçamentária e física]
  N --> O
  O --> P[Prestação de contas e fiscalização]
  P --> Q[Conciliação e encerramento]
```

| Fase/estado proposto | Atores e permissão | Evento/documento/condição | Exceção e notificação |
|---|---|---|---|
| `DRAFT` | Autor/assessor elabora; assessor não firma autoria por conta própria. | Identidade do mandato, exercício, objeto e beneficiário; rascunho ainda não é ato. | Rascunho inválido fica privado; avisar responsável. |
| `PROTOCOLLED` | Secretaria legislativa protocola. | Número, timestamp, arquivos/hash, exercício e recibo. | Reenvio idempotente devolve protocolo existente. |
| `TECHNICAL_REVIEW` | Comissão/órgãos autorizados. | Pareceres assinados e versões examinadas. | Diligência retorna à instrução; ausência de prazo local impede calcular vencimento. |
| `IN_LEGISLATIVE_PROCESS` | Comissão, Mesa e plenário conforme Regimento. | Pauta, parecer, quórum, ata, votos/resultado quando legalmente exigidos. | Vista/retirada/impedimento parlamentar são atos distintos. |
| `APPROVED` / `REJECTED` | Autoridade competente conforme Lei Orgânica/Regimento. | Ato final e evidência de aprovação/recusa. | Falta de quórum/documento não equivale a aprovada. |
| `BUDGET_LINKED` | Contabilidade/secretaria legislativa. | Dotação/ação/LOA e soma; parecer de consistência. | Divergência de saldo fica em bloqueio conciliável. |
| `FORWARDED` / `RECEIVED` | Protocolo Câmara→Executivo. | Protocolo de envio, destinatário e confirmação. | Falha no recibo mantém enviada sem presumir aceita. |
| `EXECUTIVE_ANALYSIS` | Unidade executiva/Procuradoria/contabilidade. | Plano, análise, competência, documentos e condições. | Diligência volta à revisão, não apaga estado anterior. |
| `TECHNICAL_IMPEDIMENT` | Autoridade competente. | Fato, dispositivo, evidência, comunicação, ciência e oportunidade de saneamento cabível. | Remanejamento exige base legal, ato, saldo e autoridade. |
| `EXECUTION` | Ordenador, contabilidade, unidade técnica, tesouraria. | Empenho→liquidação→pagamento, etapas físicas; evidência e conciliação. | Anulações, glosas, cancelamento e atraso são trilhas próprias. |
| `ACCOUNTABILITY` | Beneficiário/unidade/gestor/controle. | Prestação de contas, análise, diligência, decisão e publicidade da parcela liberável. | Inadimplência não é aprovação tácita; consequências somente segundo regime legal. |
| `CLOSED` | Autoridade e controle com poderes definidos. | Conciliação final, metas, pagamentos/saldos, decisão, arquivo e relatório público. | Pendências mantêm aberto/encerrado com ressalva conforme ato local, nunca ocultas. |

## B — Impedimento técnico

1. **Identificação:** unidade vincula o obstáculo ao plano/dotação/meta; usuário não pode registrar somente texto livre.
2. **Motivação:** registra fatos, norma/local, requisito, evidência, impacto financeiro/físico e autoridade competente; classificação da hipótese conferida pelo jurídico.
3. **Comunicação:** notifica autor, beneficiário ou unidade pelos canais do rito; grava versão enviada, destinatário, protocolo e ciência.
4. **Saneamento:** interessado apresenta versão/documento; protocolo preserva a anterior e não reinicia prazo a menos que regra autorize.
5. **Reanálise/decisão:** autoridade diferente ou revisão independente quando exigida; motivação e ato guardados.
6. **Resultado:** viabilização retorna a execução; impossibilidade só habilita remanejamento se lei do exercício permitir e autoridade aprovar; caso contrário é encerrado com status/efeito jurídico indicado pelo jurídico.
7. **Exceções:** erro de classificação, prazo controvertido, conflito de interesses, força maior, desistência e contingenciamento são motivos separados; nenhum causa remanejamento automático.

## C — Emenda estadual/federal recebida

`Identificada → Instrumento/origem verificado → Plano e requisitos da esfera conferidos → Receita/conta/fonte conciliada → Destinação autorizada → Execução física/financeira → Prestação de contas/órgão competente → Encerramento`.

- Recebimento e referência federal/estadual ficam em agregados separados da programação municipal.
- Para transferência especial federal, validar plano e registro na plataforma federal se o regime aplicável exigir; para outras transferências usar o instrumento/plataforma próprios.
- Conta vinculada, códigos fonte/aplicação, prazos e prestação são condicionais à modalidade, à regulamentação vigente e à decisão aplicável.
- Divergência do concedente/valor/data gera conciliação, sem ajuste silencioso.

## D — Transparência

`Registro interno → Validação de origem e qualidade → Revisão da classificação/privacidade → Publicação da versão liberável → Atualização de eventos e valores → Retificação aditiva e auditável`.

- Serviço público lê apenas projeção/allowlist publicada. Dados restritos não são buscados para depois escondidos no React.
- Cada publicação indica tenant/ente, exercício, fonte, atualização, metodologia e estado de sincronização.
- Publicação negativa/sem registros indica “nenhum registro encontrado no período consultado”, não “sem emendas” se origem ainda não sincronizada.
- Retificação publica a versão corrigida, preserva o histórico e identifica responsável/motivo; nenhuma URL de arquivo privado é transformada em pública automaticamente.

## E — Encerramento

1. Bloquear novos lançamentos no período que autoridade declarou fechado; não cancelar direitos nem retenções por conveniência.
2. Conciliar valores autorizados, dotações, empenhos, liquidações, pagamentos, anulações, transferências, saldo e restos a pagar com a fonte contábil.
3. Validar meta física, aceite, prestação, decisão de controle, pendências e fundamento para eventual tratamento residual.
4. Emitir snapshot final assinado/logado; publicar partes obrigatórias; armazenar versão interna conforme política de documentos.
5. Reabertura só por autoridade competente, com motivo, permissões segregadas, novo evento e recálculo comparável.

## Eventos, transições e estados

Toda transição guarda `aggregate_id`, `from/to`, comando, ator, papel, instituição, timestamp UTC, request/correlation ID, fundamento, documentos e resultado. Estado atual é uma projeção consistente dos eventos; evento emitido não é editado. APIs de comando validam estado concorrente/versão, norma vigente e saldo dentro da transação. Eventos externos usam chave idempotente e fila de divergência.

Notificação, API e relatório são efeitos colaterais posteriores e retomáveis; não são prova de votação, protocolo oficial, contabilização ou entrega. A máquina de estados final deve ser aprovada por Legislativo, Executivo, jurídico e contabilidade antes de treinamento de produção.
