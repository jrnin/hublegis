# 17 — Contrato de integração por eventos Câmara–Prefeitura

**Versão conceitual:** `1.0-draft`; sem API, filas ou credenciais implementadas.
**Dados de exemplo:** inteiramente fictícios; UUIDs e nomes abaixo não identificam o cliente.

## Envelope obrigatório

| Campo | Tipo/conteúdo | Regra |
|---|---|---|
| `event_id` | UUID | Identificador único do evento emitido; preservado em retries. |
| `event_type` | Nome versionável | Vocabulário controlado, por exemplo `amendment.submitted`. |
| `schema_version` | string | Versão incompatível muda a versão; consumidor recusa versão desconhecida com erro claro. |
| `occurred_at` | timestamp ISO-8601 UTC | Hora do ato na origem, não hora de recebimento. |
| `emitted_at` | timestamp ISO-8601 UTC | Hora de emissão do envelope. |
| `installation_id` | UUID opaco | Instalação autorizada; consumidor verifica no contexto autenticado, não confia somente no valor do payload. |
| `municipality_code` | código oficial | Referência contextual validada; nunca credencial. |
| `organization_id` | ID opaco | Organização que praticou o ato; validado contra a identidade de serviço e permissões. |
| `source_system` | ID de registro | Sistema responsável pelo dado emitido. |
| `actor` | ID interno + papel institucional | Identifica autor institucional, não precisa expor dados pessoais no evento. |
| `aggregate` | tipo e identificador público/interno permitido | Referência do agregado e versão esperada. |
| `correlation_id` | UUID | Liga o ciclo ponta a ponta sem substituir `event_id`. |
| `idempotency_key` | string estável | Única por origem/instalação/evento; mesma chave e mesmo conteúdo não repetem efeito. |
| `classification` | enum | `PUBLIC`, `INSTITUTIONAL`, `RESTRICTED`; consumidor não pode rebaixar classificação sem autoridade. |
| `document_refs` | lista de identificadores/hash | Referências opacas, não URL pública nem token; acesso a arquivo é autorizado separadamente. |
| `data` | objeto tipado minimizado | Somente campos necessários ao evento; sem credenciais, conta completa ou PII acessória. |
| `integrity` | assinatura/versão de chave | Assinatura digital/MAC conforme acordo de IAM; chave em secret manager e rotação externa ao contrato. |

## Vocabulário e responsabilidades

| Evento | Emissor esperado | Consumidor | Pré-condição/efeito |
|---|---|---|---|
| `amendment.created` | Serviço/organização legislativa | Câmara e serviço autorizado | Rascunho; ainda não é encaminhamento oficial. |
| `amendment.submitted` | Câmara | Prefeitura e auditoria | Protocolo legislativo concluído; cria pendência de recebimento, não um ato executivo. |
| `amendment.approved` | Câmara | Prefeitura e projeção pública autorizada | Deliberação registrada com referência a ato e exercício válidos. |
| `amendment.forwarded` | Câmara | Prefeitura | Remessa com comprovante/identificador; retry idempotente. |
| `amendment.received` | Prefeitura | Câmara/auditoria | Recibo de recebimento do Executivo; não implica análise favorável. |
| `amendment.technical_review_completed` | Prefeitura | Câmara/auditoria | Análise fechada por responsável, fundamento e resultado publicável/restrito conforme regra. |
| `amendment.impediment_registered` | Prefeitura | Câmara e responsáveis autorizados | Impedimento motivado, prazo/base e documentos; não encerra automaticamente rito de recurso/resposta. |
| `amendment.reallocation_approved` | Autoridade competente configurada | Organizações autorizadas | Só após aprovação requerida pelo dispositivo/norma aplicável. |
| `amendment.commitment_registered` | ERP/contabilidade municipal ou fonte autorizada | Serviço de Emendas | Evento contábil conciliável; não cria empenho no ERP. |
| `amendment.payment_registered` | ERP/contabilidade/tesouraria | Serviço de Emendas e projeção | Pagamento efetivo identificado e conciliado; tentativa/ordem pendente não equivale a pagamento. |
| `amendment.execution_completed` | Executivo/autoridade competente | Câmara e público após liberação | Conclusão baseada em prestação/entrega aceita, não somente status manual. |

O serviço registra recebimento, valida, deduplica e mantém fila explícita de conflito. Evento válido não dá ao consumidor autoridade para editar o ato da organização emissora.

## Segurança, duplicidade e recuperação

- Transporte sobre TLS; autenticação serviço-a-serviço e autorização por `installation_id`, emissor, destinatário, evento e escopo. Preferir assinatura verificável ou mTLS/OAuth2 client credentials após escolha do IAM.
- Segredos nunca entram em payload/log; rotação, revogação e armazenamento são tratados por fluxo de ambiente/secret manager.
- O consumidor aplica inbox/outbox transacional, chave idempotente e verificação de versão. Mesmo evento/retry retorna o recibo original; mesma chave com corpo diferente vira conflito e bloqueio para conciliação.
- Cada recepção guarda hash do conteúdo, emissor, versão, resultado, horários, correlation e motivo de recusa, respeitada minimização/retention.
- Erro transitório: retry exponencial com limite e jitter; rejeição de schema/autorização: dead-letter sem retry cego; operação humana reprocessa após correção, sem mudar identidade nem duplicar.
- Relógio incorreto, ordem fora de sequência, agregado com versão antiga e origem divergente são conflitos que exigem reconciliação; não sobrescrever nem inferir ordem apenas pelo recebimento.
- Recibo técnico de HTTP significa recebido para processamento; só recibo de domínio documenta protocolo/ato oficial, conforme norma.
- Métricas: backlog e idade, retries, rejeições por schema/assinatura, duplicidades, divergências e último sincronismo. Logs não guardam conteúdo sensível completo.

## Exemplo fictício de payload

```json
{
  "event_id": "3f4e5f60-1111-4abc-8def-1234567890ab",
  "event_type": "amendment.submitted",
  "schema_version": "1.0",
  "occurred_at": "2026-11-06T12:00:00Z",
  "emitted_at": "2026-11-06T12:00:03Z",
  "installation_id": "9f9b8c7d-2222-4abc-8def-1234567890ab",
  "municipality_code": "0000000",
  "organization_id": "7a6b5c4d-3333-4abc-8def-1234567890ab",
  "source_system": "legislative-demo",
  "actor": { "institutional_id": "member-demo-17", "role": "legislative_author" },
  "aggregate": { "type": "amendment", "public_id": "DEMO-2027-0001", "version": 4 },
  "correlation_id": "4c5d6e7f-4444-4abc-8def-1234567890ab",
  "idempotency_key": "legislative-demo:demo-install:amendment.submitted:DEMO-2027-0001:v4",
  "classification": "INSTITUTIONAL",
  "document_refs": [
    { "document_id": "doc-demo-001", "sha256": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" }
  ],
  "data": {
    "exercise": 2027,
    "budget_action_ref": "ACTION-DEMO-01",
    "purpose": "Exemplo fictício para documentação",
    "protocol_ref": "PROTO-DEMO-2027-01"
  },
  "integrity": { "algorithm": "detached-signature-to-be-agreed", "key_id": "demo-key-v1", "signature": "DEMO-ONLY-NOT-A-CREDENTIAL" }
}
```

`0000000` e os demais identificadores são placeholders demonstrativos, não chaves oficiais. O exemplo não contém endereço, telefone, CPF, token, assinatura real ou documento de cidadão.

## Homologação necessária

Antes de aceitar contrato: aprovadores de cada organização; OpenAPI/JSON Schema versionados; threat model e testes de assinatura, replay, IDOR, idempotência e conflito; tempos/retry definidos; ambiente de sandbox autorizado; retenção, interoperabilidade e protocolo legal aprovados. Nenhum endpoint ou chamada foi criado/ativado nesta Sprint 0.1.
