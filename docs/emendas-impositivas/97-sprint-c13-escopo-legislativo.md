# C1.3 — Avanço técnico somente do Legislativo

**Data:** 2026-11-10  
**Estado:** avanço técnico provisório; autorização institucional e operações reais continuam bloqueadas.

## Direção recebida

Nesta etapa, o fluxo da Prefeitura/Executivo fica fora do escopo. As versões `Formulario_Emendas_Impositivas_Camara_Urania_Preenchido_1794298609459.docx` e `0_Formulario_Emendas_Impositivas_Camara_Urania_Preenchido_1794299334096.docx` podem orientar preparação técnica, mas não valem como homologação. Na versão mais recente, D1/D2 têm “Aprovar” marcado, enquanto o cabeçalho ainda declara a minuta pendente de deliberação e homologação, a seção 6 diz que nenhuma opção foi aprovada e os campos de autoridade/data/assinatura permanecem pendentes. Essa contradição impede tratar os itens como decisão formal.

## Escopo legislativo provisório

- Manter o cadastro e a edição de **rascunhos legislativos** como foco.
- Restringir a interface C1.2 ao estado técnico `elaboration` (“em elaboração”). Estados posteriores não são disponibilizados pela interface nesta etapa.
- Tratar vereador, equipe técnica legislativa, administrador institucional e controle interno apenas como perfis candidatos da minuta; não associá-los a contas ou grants reais.
- Manter o administrador institucional sem permissão de escrita de emendas na política sintética de teste.
- Não implementar nesta etapa protocolo/encaminhamento à Prefeitura, análise executiva, impedimentos executivos, remanejamentos, execução ou publicação pública.
- Coautoria, identidade do autor e delegação da equipe não são aceitas como comprovadas só pelo texto da minuta; sua validação e trilha precisam de decisão e fonte institucional.
- Para continuar o desenvolvimento visual, o usuário autorizou um sandbox de Development com dados sintéticos e gravações somente em memória, sem persistência após recarregar. O banner informa esse limite e que permissões reais não estão ativadas.

## Alterações e validação

- O tipo de consulta da interface permite filtrar somente rascunhos legislativos em elaboração.
- O teste isolado da aplicação usa um perfil sintético de parlamentar para testar rascunhos; também verifica que administrador institucional e perfil executivo não ganham escrita/leitura de emendas por padrão. Isso não configura uma regra ativa.
- O serviço do sandbox implementa listagem, detalhe, resumo, criação e edição versionada apenas sobre um mapa em memória com conteúdo sintético. Ele não usa `fetch`, armazenamento local, API, PostgreSQL ou outro banco.
- As rotas permanecem dentro do `AuthenticatedApp` e `SafeLayout` existentes. Nenhuma identidade é simulada para contornar o login.
- O carregador do sandbox só é habilitado pelo build Development; o build de produção concluiu sem os marcadores e módulos do sandbox nos assets públicos. Fora de Development, o serviço padrão continua fail-closed.
- Nenhum adaptador institucional, grant real, usuário, membership, dado real, consulta ou escrita em banco foi adicionado.
- Nenhuma migration, seed, alteração de OIDC, acesso à Produção ou deploy foi executado.
- **45 testes aprovados**; o build de produção também concluiu com sucesso. A verificação TypeScript global permanece com 363 diagnósticos em módulos preexistentes, sem novos erros nos arquivos C1.2/C1.3.

## Pendências que continuam bloqueando a ativação

1. Deliberação formal da autoridade competente da Câmara, com foco em D1/D2 e referências oficiais; a minuta atual não basta.
2. Confirmar perfis existentes, autorias e vínculo entre identidade institucional e parlamentar.
3. Definir como uma autorização de delegação da equipe será verificada e registrada.
4. Homologar a semântica do estado “em elaboração” e o momento de encerramento da edição.
5. Revisar juridicamente qualquer regra de coautoria, limite, prazo ou publicação.

Enquanto esses itens não forem formalmente confirmados, o serviço de aplicação permanece sem conexão operacional e falha fechado. Esta etapa não inicia C2.
