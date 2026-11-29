# 91 — Sprint C1: implementação segura da gestão de emendas

## Escopo executado

Foi preparada a camada de aplicação de rascunhos sem iniciar a operação autenticada:

- Contrato de formulário estrito para exercício, número, autoria, descrição, justificativa, valor, destinatário, área e objeto.
- Código monetário e escala decimal obrigatórios; conversão exata para unidade menor inteira, sem moeda, casas ou limite presumidos.
- Criação exclusivamente no estado conceitual `elaboration`; atualização somente de rascunho e com versão esperada.
- Consulta paginada, busca textual, filtro por exercício/situação e detalhe limitado ao município e organização selecionados.
- Porta de repositório que exige gravação atômica do agregado, vínculos, revisão imutável, evento e auditoria.
- Adaptador SQL baseado nas 17 tabelas existentes. O comando de criação é uma única instrução atômica; edição usa versão otimista e mantém revisão, evento e auditoria sem UPDATE/DELETE.
- A autorização continua negada por padrão. O serviço só aceita a política recebida por injeção; nenhuma política foi configurada para o runtime.

## Limites mantidos

- Não foram registradas rotas HTTP do módulo e a interface permanece informativa; listagem, formulário operacional e detalhe ainda não estão ligados à aplicação.
- O adaptador SQL não foi executado contra PostgreSQL. A suíte não acessa banco.
- Não foram feitas migrations, seeds, inserts, updates, login OIDC, alteração de autenticação, concessões RBAC, deploy ou acesso a Production.
- O schema de vínculos não armazena perfil institucional; a matriz de permissões continua pendente. Também não foram provisionados dados de exercício, organização ou autoria para operação.
- Campos ampliados da emenda são preservados no snapshot versionado; `destinationObject` também alimenta a descrição da destinação. Não foi adicionada coluna ou tabela.
- A classificação do evento é obrigatória na configuração do serviço; nenhum rótulo de classificação foi definido para o runtime.

## Classificação

**PASS parcial:** serviços de aplicação e persistência isolados preparados com negação por padrão.  
**BLOCKED:** CRUD integrado no painel enquanto a autorização institucional, o contexto de operação e os dados institucionais de Development não estiverem formalmente definidos.

