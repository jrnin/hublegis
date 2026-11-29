# 03 — Requisitos funcionais

**Total especificado: 54 RF.** Regras configuráveis por exercício/instituição dependem de fonte normativa aprovada; o produto não inventa prazo, percentual, beneficiário permitido ou fluxo legal.

## Convenções para os requisitos

- **P0:** bloqueia integridade legal, financeira, segregação ou dever de publicação; não se libera sem teste.
- **P1:** ciclo operacional completo.
- **P2:** automação, conveniência ou integração opcional.
- Critério geral por requisito: operação autenticada e autorizada no servidor, validação de tenant + instituição + exercício, evento/auditoria registrada, erro explícito, dados restritos invisíveis ao público e teste automatizado de caminho positivo e negativo.
- Ator plural não implica autorização automática para todos; ver matriz RBAC em `07-permissoes-rbac.md`.

## RF-LEG — Legislativo (15)

| ID / prioridade | Ator e pré-condição | Regras, fluxo e aceite resumidos | Alternativa/exceção, dependências |
|---|---|---|---|
| RF-LEG-01 P1 | Admin legislativo; instituição ativa. | Cadastrar parlamentar e identidade institucional; conferir chave oficial única e evitar duplicidade no mesmo tenant. | Mandato encerrado mantém autoria histórica; depende de tenant e catálogo de instituições. |
| RF-LEG-02 P0 | Admin; exercício/LOA publicado. | Registrar ano, datas, legislação versionada e estado de abertura; toda emenda fica presa ao exercício de origem. | Não apagar exercício com emendas; reabertura auditada e justificada. |
| RF-LEG-03 P0 | Jurídico/contabilidade; norma local certificada. | Configurar limites, quotas, reservas, prazos, regra de execução equitativa e regras de destinação com documento, vigência e aprovador. | Ausência de regra = `PENDENTE_DE_NORMA_LOCAL`; não calcular quota padrão. |
| RF-LEG-04 P1 | Parlamentar/assessor; mandato e exercício válidos. | Criar rascunho identificável, com número externo separado do UUID interno; rascunho não é publicação/aprovação. | Duplicidade importada recebe conflito e não sobrescreve original. |
| RF-LEG-05 P0 | Autor/servidor autorizado; mandato vigente na data aplicável. | Associar um ou mais autores e papéis; registrar autoria/assinatura e regra legal. | Coautoria não pode ser deduzida do usuário que operou. |
| RF-LEG-06 P1 | Autor; proposta em rascunho. | Registrar objeto, justificativa, finalidade, programa/ação, metas e localização; identificar edição e responsável. | Campos normativos condicionais vêm da regra do exercício. |
| RF-LEG-07 P0 | Autor; beneficiário identificável. | Vincular órgãos, OSCs ou outros beneficiários com natureza jurídica/documento verificados e destino final, protegendo dados privados. | Beneficiário não validado ou vedado fica em análise, não aprovado. |
| RF-LEG-08 P1 | Usuário autorizado; política documental vigente. | Anexar evidência tipada, hash, autoria, datas, descrição, classificação, versão e proveniência; registrar visualização/download restritos. | Documento substituído é versionado/revogado, nunca apagado destrutivamente. |
| RF-LEG-09 P0 | Comissão técnica; proposta protocolada. | Avaliar viabilidade técnica, orçamento, objeto e condições com parecer assinado, itens pendentes e data; nenhuma aprovação automática por OCR. | Parecer adverso conduz a diligência/impedimento conforme lei local. |
| RF-LEG-10 P1 | Secretaria legislativa; processo aberto. | Manter sequência de fases, responsável, atos, datas e documentos; transições obedecem configuração legal vigente. | Correção é novo evento auditável; não apagar passo protocolado. |
| RF-LEG-11 P1 | Comissão competente; análise concluída. | Produzir parecer(es), conclusão, fundamento, assinaturas, data e votação/resultado quando aplicável. | Adiamento, vista, divergência e impedimento do membro documentados. |
| RF-LEG-12 P0 | Plenário/autoridade prevista; pauta válida. | Registrar deliberação, quórum/resultado exigido, ata e ato final, além de agentes que concluíram a decisão. | Voto ausente, quórum inválido ou nulidade bloqueiam aprovação; requisitos dependem do Regimento. |
| RF-LEG-13 P0 | Contabilidade/legislativo; LOA e norma do exercício vigentes. | Vincular programação aprovada à dotação, reserva, programa, ação, fonte e valor autorizado; controlar múltiplas dotações. | Remanejamento de códigos ou suplementação cria nova versão e não sobrescreve vínculo original. |
| RF-LEG-14 P1 | Autoridade legislativa; ato aprovado/publicável. | Encaminhar formalmente ao Executivo, registrar destinatário, protocolo, data, conteúdo/hash e confirmação de recebimento. | Falha de entrega retentável idempotente; nenhuma notificação é prova de protocolo oficial. |
| RF-LEG-15 P1 | Vereador/comissão/controle; direito de leitura válido. | Registrar fiscalização, diligência, solicitação e resposta, evidências, prazo configurado e resultado, sem alterar o executor. | Atraso fica sinalizado; sanção não é automatizada. |

## RF-EXE — Executivo (17)

| ID / prioridade | Ator e pré-condição | Regras, fluxo e aceite resumidos | Alternativa/exceção, dependências |
|---|---|---|---|
| RF-EXE-01 P0 | Protocolo executivo; encaminhamento verificável. | Receber em fila institucional, emitir protocolo interno e manter origem/autor/data/versão. | Reenvio idempotente reconhecido sem duplicar processo. |
| RF-EXE-02 P1 | Gestor de distribuição; unidade ativa. | Distribuir por competência a secretaria, servidor e suplente; manter histórico e prazo aplicável. | Redistribuição requer motivo, vigência e responsável. |
| RF-EXE-03 P0 | Procurador/técnico; documentação mínima. | Registrar parecer jurídico e técnico separadamente, área, signatário, conclusão, fundamento e versão dos documentos examinados. | Diligência/pendência bloqueia aprovação da próxima etapa. |
| RF-EXE-04 P0 | Secretaria e beneficiário; objeto validável. | Criar plano com objetivo, metas, público, localização, etapas, custo, cronograma, fonte, método e resultado mensurável segundo instrumento. | Plano incompleto volta com pendências identificadas; MROSC somente quando enquadrado. |
| RF-EXE-05 P0 | Unidade técnica; proposta recebida. | Avaliar necessidade, competência, cronograma, custo, capacidade, local, documentos e conformidade; conclusão motivada. | Viabilidade condicional registra condições e bloqueios. |
| RF-EXE-06 P0 | Unidade competente; causa documentada. | Abrir impedimento técnico com hipótese legal, fatos, evidência, autoridade, data e emenda/destinação afetada. | Categoria livre não autoriza impedimento imotivado. |
| RF-EXE-07 P0 | Gestor; notificação efetiva. | Notificar autor/unidade/beneficiário na forma local; guardar canal, conteúdo, entrega e resposta; registrar saneamento/reanálise. | Prazo nunca é calculado por valor genérico nacional; é versionado pela norma local. |
| RF-EXE-08 P0 | Autoridade legal; impedimento reconhecido. | Propor e deliberar remanejamento somente quando a lei permitir, com origem/destino, saldo, motivação, autoria, decisão e atualização da LOA. | Preservar programação original; quota livre não aceita sem competência. |
| RF-EXE-09 P0 | Contabilidade; exercício e LOA. | Registrar classificação, dotação, fonte, códigos Audesp, conta vinculada quando aplicável, reserva e saldo por emenda. | Dispensa de conta apenas para hipótese oficial delimitada; outras modalidades exigem controle aprovado. |
| RF-EXE-10 P0 | Ordenador; saldo e objeto autorizados. | Associar empenho único/parcelado ao saldo, fornecedor/beneficiário, data, classificação e documento. | Anulação/estorno como evento compensatório, com conciliação, sem apagar valor anterior. |
| RF-EXE-11 P0 | Liquidante; prova de entrega/medição. | Confirmar credor, objeto, valor, competência e evidência de liquidação antes de liberar pagamento. | Parcial, glosa, devolução e liquidação substitutiva são explicitamente rastreadas. |
| RF-EXE-12 P0 | Tesouraria; liquidação autorizada. | Registrar ordem e data de pagamento, valor, recebedor legal, fonte/conta e comprovante, conciliando com empenho/liquidação. | Rejeição bancária, bloqueio, devolução e estorno não são pagamentos confirmados. |
| RF-EXE-13 P0 | Contabilidade; documento de origem federal/estadual. | Importar/registrar recurso recebido, esfera originária, concedente, modalidade, instrumento, datas, identificador e plataforma oficial. | Divergência de origem não altera classificação silenciosamente; reconciliação pendente. |
| RF-EXE-14 P0 | Contabilidade; exercício encerrado. | Tratar restos a pagar pelo exercício, saldo, condição legal, liquidação e pagamentos subsequentes; preservar vínculo original. | Estorno, inscrição/cancelamento/baixa dependem de permissão e justificativa. |
| RF-EXE-15 P1 | Fiscal técnico; plano aprovado. | Acompanhar entrega/quantidade/local, medição, metas, cronograma e evidência física relacionando com a execução financeira. | Mudança de meta/plano requer aprovação e trilha própria. |
| RF-EXE-16 P0 | Gestor da parceria/unidade; prestação apresentada. | Receber, versionar, analisar metas, extratos/comprovantes e resultados; registrar diligência e decisão, sem transformar pendência em quitação. | Aplicar rito da modalidade (MROSC, execução direta, transferência etc.). |
| RF-EXE-17 P0 | Ordenador/controle; financeira e física conciliadas. | Encerrar com parecer, saldo, pagamentos, metas, prestação, pendências, documentos e publicação; gerar snapshot final. | Pendência substancial impede encerramento definitivo. |

## RF-TRA — Transparência (14)

| ID / prioridade | Ator e pré-condição | Regras, fluxo e aceite resumidos | Alternativa/exceção, dependências |
|---|---|---|---|
| RF-TRA-01 P0 | Cidadão; rede pública. | Listagem pública acessível sem autenticação dos campos liberados; isolamento/anonimização no backend. | Falha do provedor não expõe consulta interna nem mostra números financeiros fictícios. |
| RF-TRA-02 P0 | Público; registros publicados. | Identificador estável e exercício/origem/modalidade/status, plano, dotação e atos necessários para entender cada emenda. | Número interno técnico não substitui identificador público. |
| RF-TRA-03 P0 | Público; autoria de ato. | Mostrar parlamentar/órgão autor e vigência do mandato conforme norma, sem confundir operador com autor. | Dado pessoal acessório não necessário não é publicado. |
| RF-TRA-04 P0 | Público; beneficiário validado. | Mostrar nome/razão, tipo, destino e executor final de acordo com regime e classificação. | Pessoa natural/dado sensível exige minimização e avaliação legal. |
| RF-TRA-05 P0 | Público; autorização contábil. | Publicar valores autorizados, comprometidos, liquidados, pagos e devolvidos separadamente, com origem/fonte. | Valores calculados apenas de eventos conciliáveis; lacuna é sinalizada. |
| RF-TRA-06 P0 | Público; registro de transição auditado. | Publicar situação atual, data da atualização e explicação compreensível, mantendo cronologia pública compatível. | Estado interno restrito é mapeado para rótulo público aprovado. |
| RF-TRA-07 P0 | Público; evento permitido. | Mostrar alterações anteriores/nova situação, data, fundamento e origem; sem snapshot que revele informação privada. | Correção de dado não oculta alteração histórica. |
| RF-TRA-08 P0 | Público; documento classificado. | Disponibilizar documentos publicáveis em versão apropriada, com título/data/tipo, sem link de storage privado. | Revisão/redação de dados antes de publicar; restrição motivada e rastreada. |
| RF-TRA-09 P1 | Público; dados contábeis reconciliados. | Indicadores por exercício, esfera, secretaria, origem, empenho, liquidação, pagamento e saldo com fórmula/metodologia descrita. | Denominador e atualização visíveis; não contar estados confundidos como pagos. |
| RF-TRA-10 P1 | Público; metas publicáveis. | Progresso físico com unidade, meta aprovada, quantidade entregue, período e evidência publicável. | Progresso não informado mostrado como “sem atualização”, não 0%. |
| RF-TRA-11 P1 | Público; dataset autorizado. | Filtros combináveis com paginação no servidor por exercício, modalidade, origem, autor, beneficiário, unidade, valor e situação. | Teste de autorização anônimo e de resistência a parâmetros inválidos. |
| RF-TRA-12 P1 | Público; consulta filtrada. | CSV exporta mesma visão filtrada, codifica valores/data, protege contra fórmula e limita volume. | Limite paginado ou job assíncrono seguro. |
| RF-TRA-13 P1 | Integrador público; escopo versionado. | API somente leitura, versionada, documentada e rate-limited com esquema estável e nenhum campo privado. | Depreciação e cache com política clara; sem endpoint administrativo exposto. |
| RF-TRA-14 P0 | Público; publicação concluída. | Exibir timestamp/fuso da última atualização, origem e estado de sincronização. | Falha de ingestão atualiza alerta, não oculta o horário antigo. |

## RF-ADM — Administração (8)

| ID / prioridade | Ator e pré-condição | Regras, fluxo e aceite resumidos | Alternativa/exceção, dependências |
|---|---|---|---|
| RF-ADM-01 P0 | Jurídico/contabilidade; documento vigente. | Configurar regra por tenant, exercício, esfera, modalidade e data, com texto oficial/hash, artigo, autor e aprovador. | Sem aprovação a regra fica em rascunho e o processo é bloqueado. |
| RF-ADM-02 P0 | Jurídico/gestor; norma local. | Configurar prazos com fonte, início, feriados/calendário, exceções e unidade de contagem; guardar versões. | Nunca assumir dias úteis/corridos ou prorrogação por convenção. |
| RF-ADM-03 P0 | Administrador da plataforma e administradores dos entes. | Gerir contas, convites, suspensão e revogação no tenant correto; logins/senhas tratados pelo mecanismo seguro existente ou fluxo futuro aprovado. | Não permitir autoelevação, senha compartilhada ou conta cruzada implícita. |
| RF-ADM-04 P0 | Gestor institucional; órgão/unidade existente. | Administrar secretarias, comissões, áreas, competências, delegações, suplentes e períodos de vigência. | Desativação preserva vínculos e históricos; reatribuição auditada. |
| RF-ADM-05 P0 | Controle interno; leitura autorizada. | Pesquisar/exportar trilhas por ator, emenda, evento e data; eventos são append-only, acesso de auditoria também logado. | Retenção/expurgo apenas por política legal aprovada, nunca por CRUD comum. |
| RF-ADM-06 P1 | Administrador de fluxo; contatos autorizados. | Configurar templates e canais, retry seguro, opt-out quando aplicável e registro de tentativa/resultado. | Notificação falha não avança estado nem duplica efeito externo. |
| RF-ADM-07 P0 | Autoridade de transparência; classificação válida. | Configurar campos, documentos, redactions e data de publicação pública por regra, justificativa e aprovador. | Não publicar restrito como fallback. |
| RF-ADM-08 P1 | Administrador técnico; contrato e credencial disponíveis em secret manager. | Ativar/pausar conectores, mapeamentos, versão, rotinas, idempotência e saúde sem mostrar segredo. | Falha fica explícita e reprocessamento não duplica movimento. |

## Contagem

| Domínio | Quantidade |
|---|---:|
| RF-LEG | 15 |
| RF-EXE | 17 |
| RF-TRA | 14 |
| RF-ADM | 8 |
| **Total** | **54** |

Fluxos alternativos e exceções fazem parte do critério de aceite; a tabela não concede poderes jurídicos. Na Sprint 1 cada requisito deverá ser detalhado como história/teste com a norma local anexada antes de entrar em sprint executável.
