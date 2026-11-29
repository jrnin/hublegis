# 16 — Segregação institucional e RBAC proposto

**Natureza:** política conceitual para o futuro serviço; não representa autorização, tabela ou middleware existente.
**Premissa:** instalação isolada por município, com identidades e escopos separados para Câmara e Prefeitura. A segregação não pode depender de ocultar botões.

## Princípios de autorização

1. Usuário individual autenticado; memberships temporais e revogáveis por organização.
2. Cada requisição, job, arquivo, exportação e notificação autoriza ação **e** recurso, instalação, município, organização, unidade, exercício e estado relevantes.
3. Negar por padrão; escopo vem da sessão/token validado e membership ativo no servidor, nunca apenas de `organization_id` do corpo/URL.
4. Vínculos com ambas as instituições são explícitos e podem ser permitidos sem conceder papel global.
5. Separar autoria, aprovação, execução financeira, conciliação, publicação e auditoria; conflitos/delegações são limitados no tempo e registrados.
6. Acesso de suporte técnico ao conteúdo é negado por padrão; exceções temporárias exigem justificativa, autorização e auditoria.
7. Autenticação e identificadores previsíveis não substituem verificações de propriedade; evitar IDOR em toda ação e caminho de arquivo.
8. Mudança/correção cria evento; não altera registro histórico que sustenta ato financeiro ou deliberativo.

## Matriz conceitual de responsabilidade e propriedade

| Dado/ato | Dono/responsável de origem | Pode alterar no serviço | Leitura institucional | Evidência/auditoria |
|---|---|---|---|---|
| Proposição/autoria/mandato | Câmara | Câmara, em fase autorizada; Executivo não modifica autoria nem ato legislativo. | Câmara; Prefeitura recebe os dados necessários ao encaminhamento; público vê somente projeção aprovada. | Protocolo, autor institucional e versão do ato. |
| Deliberação e aprovação legislativa | Câmara | Autoridade legislativa conforme Regimento e rito comprovado. | Câmara; Prefeitura pode receber resultado encaminhado, sem retificar voto. | Ato, data, fundamento e registro oficial referenciado. |
| Recebimento e viabilidade técnica | Prefeitura | Unidade/servidor executivo designado, por atribuição e estado. | Executivo; Câmara acompanha somente o que seu escopo e lei autorizam. | Recibo, análise, responsável, conclusão e comunicações. |
| Orçamento e programação oficial | Prefeitura/contabilidade; norma define papel da Câmara na LOA. | Somente perfil contábil/executivo habilitado, com validação do sistema fonte; não editar conta oficial por atalho. | Compartilhamento mínimo com Câmara e público conforme obrigação legal. | Referência ao instrumento e origem da informação. |
| Empenho/liquidação/pagamento/estorno | Executivo/contabilidade/tesouraria | Perfis distintos conforme separação de funções e sistema oficial; serviço registra/concilia, não ordena ou substitui ERP. | Executivo; Câmara/controle consultam escopo autorizado; cidadão vê dados publicáveis. | Eventos de origem, reconciliação e documento. |
| Fiscalização e controle | Cada órgão dentro da competência; controle interno/externo | Controle pode registrar achados; não editar a evidência fiscalizada. | Escopo conforme competência. | Acesso de auditoria e achados também registrados. |
| Publicação/transparência | Entidade que praticou o ato e autoridade de transparência | Publicador competente libera projeção após classificação/revisão; outro Poder não publica em nome alheio. | Público recebe allowlist e documentos liberados. | Versão, revisor, fundamento, data de publicação/retificação. |
| Cadastro de identidade/roles | Cada organização administra membros de sua organização; provedor autentica identidade. | Administrador institucional apenas no próprio escopo; serviço de plataforma provisiona instalação sem ler dados de negócio. | Usuário visualiza seus memberships efetivos. | Convite, aceite, alterações, revogação e acesso privilegiado. |

“Propriedade” aqui é responsabilidade sobre a fonte e o ato, não afirmação de domínio civil sobre informação pública. Leitura, edição e divulgação são permissões diferentes.

## Papéis sugeridos por organização

- **Câmara:** administrador legislativo, parlamentar, assessor delegado, comissão/mesa conforme competência, secretaria legislativa, transparência legislativa, auditoria de leitura.
- **Prefeitura:** administrador executivo, unidade executora, área técnica, jurídico, contabilidade, tesouraria, transparência executiva, auditoria de leitura.
- **Transversais:** administrador técnico do produto (sem acesso ordinário ao conteúdo), encarregado/controle com escopo aprovado, beneficiário externo restrito ao próprio plano/processo, público anônimo somente à projeção publicada.

Os nomes são rótulos de política, não mapeamento automático do campo `users.role` do portal. O usuário externo não deve herdar acesso administrativo por compartilhar e-mail, gabinete ou domínio.

## Regras mínimas e provas requeridas

| Prova | Resultado obrigatório |
|---|---|
| Usuário Câmara tenta alterar análise exclusiva da Prefeitura. | Negado no servidor e registrado, inclusive por endpoint direto. |
| Usuário Prefeitura tenta editar autoria, proposição ou votação da Câmara. | Negado; evento de recebimento não concede alteração do ato de origem. |
| Membership expirado/revogado usa sessão ainda aberta. | Reautorização nega sem aguardar novo login, e revogação é auditada. |
| Identificador de emenda/documento de outra organização é trocado (IDOR). | Sem revelar existência, conteúdo, URL, contagem ou metadado protegido. |
| Usuário de suporte consulta um processo sem autorização. | Negado; exceção excepcional, temporária e auditada. |
| Pessoa tenta criar, liquidar, pagar e conciliar a mesma operação quando segregação exige pessoas distintas. | Política impede conflito ou exige aprovação independente e justificada. |
| Usuário tenta exportar consulta ampla ou via URL preassinada reutilizada. | Escopo é revalidado, cota aplicada e acesso expira; URL não é autorização permanente. |
| Publicação contém campo privado ou anexo não aprovado. | Endpoint público retorna somente allowlist; download privado não é público. |

Antes de homologar, duas instituições aprovam a matriz de ação/estado, nomeiam responsáveis por identidade, atendimento e revogação, e segurança assina evidências de teste. Nenhuma organização ou pessoa foi contatada nesta Sprint 0.1.
