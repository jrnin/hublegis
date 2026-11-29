# 07 — Matriz de permissões (proposta)

## Papéis e fronteiras

| Papel | Escopo e limite padrão |
|---|---|
| Administrador da plataforma | Provisiona tenant e serviço; acesso a conteúdo financeiro/pessoal é negado por padrão e concedido sob suporte excepcional, justificado e auditado. |
| Administrador legislativo | Câmara/tenant; administra configuração e usuários legislativos; não executa despesa da Prefeitura. |
| Administrador executivo | Prefeitura/tenant; configura unidades executivas; não vota nem assina ato legislativo. |
| Vereador | Próprio mandato e proposições próprias/explicitamente compartilhadas. Não aprova parecer, ordena empenho nem edita autoria alheia. |
| Assessor parlamentar | Acesso delegado ao gabinete; atua em nome de fluxo de preparo, sem assinar/autorizar ato reservado ao parlamentar. |
| Comissão legislativa | Itens distribuídos e processos de comissão; parecer conforme competência. Não movimenta execução municipal. |
| Secretaria executora | Emendas/unidades atribuídas para análise/execução; não administra usuário global nem aprova a própria despesa como único controle. |
| Contabilidade | Escopo financeiro e escrituração; importa/concilia; não decide parecer jurídico, mérito ou publicação por si. |
| Tesouraria | Executa/atesta pagamentos conforme ordem e liquidação autorizadas; separação de criação de empenho e reconciliação. |
| Controle Interno | Consulta transversal do tenant e produz achados; sem editar ou apagar a evidência que fiscaliza. |
| Beneficiário externo | Somente seus próprios planos, entregas, comprovantes e respostas solicitadas; sem acesso à contabilidade de terceiros ou pareceres restritos. |
| Cidadão | Somente projeção pública anônima e exportações permitidas. |

## Matriz por ação

Legenda: **P** permitido dentro do escopo e após validação de estado; **D** delegado/condicionado; **L** leitura pública ou apenas evidências liberadas; **—** negado. Nenhuma permissão é concedida por ocultar botão; o backend verifica tenant, instituição, unidade, vínculo ao processo e estado.

| Ação | Admin plataforma | Admin legislativo | Admin executivo | Vereador | Assessor | Comissão | Secretaria | Contabilidade | Tesouraria | Controle interno | Beneficiário | Cidadão |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Criar/editar rascunho | D | D | — | P | D | — | — | — | — | — | — |
| Visualizar dados internos | D | P | P | D | D | D | D | D | P | D | — |
| Visualizar projeção pública | L | P | P | P | P | P | P | P | P | P | L |
| Protocolar proposta | — | D | — | P | D | — | — | — | — | — | — |
| Analisar tecnicamente | — | D | D | — | — | P | P | D | D | D | — |
| Emitir parecer jurídico | — | — | D | — | — | D | D | — | D | — | — |
| Deliberar/aprovar emenda | — | D | — | D* | — | D* | — | — | — | — | — |
| Rejeitar/retirar | — | D* | — | D* | — | D* | — | — | — | — | — |
| Encaminhar/receber processo | — | P | P | — | D | D | P | — | L | — | — |
| Executar plano/registrar entrega | — | — | D | — | — | — | P | D | L | D | — |
| Registrar/empenhar | — | — | D | — | — | — | D | P | L | — | — |
| Liquidar despesa | — | — | D | — | — | — | D | P | L | — | — |
| Autorizar/pagar | — | — | D | — | — | — | — | D | P | L | — |
| Registrar impedimento | — | — | D | — | — | D | P | D | L | D | — |
| Saneamento/remanejamento | — | D* | D* | D* | D | D* | D* | D | — | D* | — |
| Prestação de contas | — | — | D | — | — | — | P | D | L | D | — |
| Publicar/retificar | D (plataforma) | D (atos da Câmara) | D (execução da Prefeitura) | — | — | — | D | D | L | — | — |
| Exportar dados restritos | D | D | D | D* | D* | D* | D* | D* | P | D* | — |
| Auditar/exportar trilha | D* | D* | D* | — | — | — | — | D* | P | — | — |
| Administrar usuários/perfis | D | P (Câmara) | P (Prefeitura) | — | — | — | — | — | — | — | — |

`D*` e `P*`: somente órgão, quórum, suplência, agente e rito previstos na lei local, Regimento e delegação. Decisão não se torna permitida apenas por ocupar papel geral de administrador. "Pagar" requer segregação: nenhum usuário pode sozinho criar, liquidar e pagar o mesmo objeto quando controles internos exigirem pessoas distintas.

## Regras de enforcement

1. Cada endpoint/job adota política deny-by-default e revalida vínculo por identificador, não por papel global apenas.
2. Escopo tenant/instituição/unidade é derivado da identidade/sessão provisionada; `tenant_id` enviado pelo navegador não autoriza acesso.
3. Restrições passam por agregados relacionados e objetos armazenados, inclusive download, busca, exportação e notificação.
4. Mudança de função, mandato, unidade ou delegação é versionada e não retroage permissões.
5. Exceção de suporte requer ticket/razão, prazo, consentimento/aprovação e auditoria.
6. Acesso de controle interno é read-only; exportação de log e leitura sensível também gera auditoria.
7. Auditoria deve detectar incompatibilidade de funções/conflito de interesse; permitir substituição temporária sem apagar histórico.
8. Beneficiário/cidadão nunca obtêm acesso a logs internos, outros beneficiários ou anexos não publicados.

**Pendente:** mapear identidade Replit/contas convidadas existente, natureza dos usuários externos, conselho ou Município alvo, critérios de acesso em dois Poderes e delegações legais.
