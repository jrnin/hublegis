# 39 — Plano de preparação do ambiente de desenvolvimento

**Escopo:** preparação e validação no projeto Replit existente; nenhum recurso externo será criado ou alterado sem autorização específica.  
**Resultado atual:** **BLOCKED**; ver evidências em `40` e relatório em `41`.  
**Limite:** este plano não autoriza migration, seed, teste com escrita, mudança de autenticação, storage ou deployment.

## Validação final — complemento que prevalece sobre a inspeção anterior

O responsável confirmou visualmente dois bancos no painel. Consultas SELECT de metadados, realizadas separadamente pelos ambientes gerenciados, confirmaram Development `heliumdb` e Production `neondb`. Isso comprova os recursos distintos, não a vinculação efetiva de cada runtime da aplicação. Ver matriz atualizada em `40`.

### Modo de desenvolvimento definido: simulado e sem efeitos externos

Esta é uma especificação de segurança, **não uma proteção já instalada**. A garantia operacional permanece pendente; não executar uploads, testes com escrita nem reiniciar o servidor para validar.

- Selecionar explicitamente um adaptador em memória para desenvolvimento; objetos sintéticos desaparecem ao encerrar o processo. Não utilizar App Storage, R2 ou dados/arquivos produtivos nesse modo.
- Bloquear todas as operações remotas de storage (inclusive geração de URLs assinadas, exclusão, ACL e limpeza de falhas) antes de resolver credenciais/conectores. Não fazer fallback de mock para R2.
- Aceitar apenas referências locais/simuladas no adaptador dev; rejeitar caminhos legados de produção, inclusive `r2/.../camaraurania/...`.
- Simular envio e consulta de e-mails/notificações; impedir a inicialização de rotinas reais em desenvolvimento. Resend não pode ser acionado pelo scheduler nem por comandos manuais.
- Vincular banco e store de sessão ao destino Development confirmado; usar secret de sessão exclusivo e cookies host-only com nomes distintos. Não copiar credenciais ou sessões produtivas.
- Remover os efeitos automáticos de inicialização do caminho de validação: a aplicação atual pode atualizar registros/sequências e aplicar migrations ao iniciar. Não importar seu entrypoint para conferir conectividade.
- A futura validação deverá demonstrar zero chamadas a clientes remotos com fakes e rejeição explícita de configurações produtivas. Só executar após autorização e comprovação dos destinos.

Preservar o funcionamento produtivo e os módulos existentes. Não criar outro projeto nem microsserviços. A implementação dessas proteções exige autorização específica; não equivale à autorização da Fase B.

### Publicação, preservação de dados e recuperação

- Metadados do serviço confirmam aplicação publicada em Autoscale, com build bem-sucedido. A configuração local publica por `npm run build` e executa `npm run start`; o código só chega à aplicação publicada mediante nova publicação. Nada foi publicado nesta validação.
- Build: Vite + esbuild. Start: `NODE_ENV=production node dist/index.js`. O banco usado pelo código é o `DATABASE_URL` efetivo desse runtime; seu destino real ainda não foi atestado por metadados da revisão publicada.
- `db:push` usa diretamente `DATABASE_URL`, sem trava de identidade/ambiente. `scripts/post-merge.sh` executa apenas build. Além disso, há migrations condicionais em `registerRoutes`, independentes do comando de publicação; não considerar a inicialização livre de escrita.
- Se o runtime usa o banco gerenciado pelo Replit, Publish compara schemas e aplica o diff com confirmações de renomeação. Se usa banco externo, esse fluxo não migra o banco externo. Confirmar o vínculo antes de qualquer mudança.
- Não pressupor cópia de dados de desenvolvimento em cada publicação. Manter desativadas opções de substituição/cópia de dados, revisar o diff e interromper diante de DROP, recriação, truncamento ou renomeação ambígua. A inspeção direcionada não demonstrou sincronização contínua de dados; não constitui auditoria de todos os scripts.
- Antes de futura mudança estrutural: confirmar recurso Production, conferir recuperação pontual/backups disponíveis em Database → Settings, registrar ponto de recuperação e validar procedimento de restauração em destino isolado autorizado. Para banco externo, verificar backups no provedor efetivo. Não gerar dumps de dados reais nesta etapa.
- Rollback de código não desfaz automaticamente alterações no banco produtivo. Restaurar banco separadamente, com autorização e análise de perda das gravações posteriores ao ponto escolhido; coordenar versão de código e schema. Backup de banco não cobre arquivos R2.

Fontes adicionais: [Publish e schema](https://docs.replit.com/features/data-and-storage/publish-database-changes), [Recuperação de dados](https://docs.replit.com/features/data-and-storage/data-recovery). Disponibilidade e retenção de backups devem ser confirmadas no painel, não presumidas.

## Referências oficiais do Replit

- [Development and production databases](https://docs.replit.com/features/data-and-storage/development-and-production): Replit documenta bancos de desenvolvimento e produção separados. No Project Editor, `DATABASE_URL` deve apontar para desenvolvimento; o publicado usa configuração de produção. A mesma documentação alerta para secrets de conexão personalizados/legados que podem substituir o destino gerenciado.
- [Secrets and configurations](https://docs.replit.com/core-concepts/project-editor/app-setup/secrets): valores sensíveis ficam em Secrets; configurações não sensíveis podem ter escopos de teste/publicação; credenciais de deployment são conferidas em Publishing → Production app secrets.
- [App Storage](https://docs.replit.com/features/data-and-storage/object-storage): buckets do App Storage são do projeto, e o armazenamento é compartilhado entre desenvolvimento e produção do mesmo Replit App. Não serve como isolamento entre esses ambientes por si só.

## Plano por recurso

### 1. PostgreSQL

1. No painel **Tools → Database**, identificar os bancos Development e Production do projeto e registrar apenas IDs/identificadores não secretos.
2. No código, a aplicação usa `DATABASE_URL` (`server/db.ts`, `drizzle.config.ts`, sessão em `server/replitAuth.ts`). Verificar se o processo do Project Editor recebe o destino de Development e se a publicação recebe o de Production; não colar nem registrar as URLs.
3. O workspace também tem a chave `NEON_DATABASE_URL`, mas a busca no código não a localizou como conexão usada. Tratar como legado/configuração até o responsável confirmar; não apagar nem substituir.
4. Se `DATABASE_URL` em Secrets for um valor customizado que a aplicação usa, não assumir que a separação gerenciada se aplica. O owner deve comparar localmente os identificadores de banco/endpoint de Development e Production, sem expor usuário, senha, host completo ou query string.
5. Se o banco dev gerenciado não estiver ligado ao processo, o responsável deve habilitar/selecionar o banco de Development na ferramenta Database do mesmo projeto e revisar a configuração do app. Não copiar dados reais, não criar recurso externo manualmente sem autorização e não executar migration até a confirmação.

### 2. Sessões e autenticação

- Manter Replit OIDC e o mecanismo de autenticação produtivo sem alteração.
- No Project Editor, usar store de sessão vinculado ao banco de Development.
- Em Publishing, conferir secret/configuração de produção para garantir chave de sessão própria ao deployment; a chave de desenvolvimento não deve ser compartilhada com a produção.
- Usar somente identidades sintéticas/localmente autorizadas para testes. Não iniciar login, criar sessões ou enviar callbacks durante esta preparação.
- Como o código atual usa `DATABASE_URL` para `connect-pg-simple` e a presença de `SESSION_SECRET` em escopo compartilhado foi observada, a separação não é considerada comprovada até o owner conferir o valor efetivamente selecionado por cada runtime sem mostrá-lo.

### 3. Storage

- Bloquear qualquer escrita de desenvolvimento ao bucket Cloudflare R2 `camaraurania`; a configuração atual é compartilhada e os adaptadores de documentos, notícias, registros em massa e licitações têm operações PUT/DELETE sem guarda de ambiente localizada.
- Não usar o Replit App Storage atual como se fosse exclusivo de desenvolvimento: a documentação oficial informa que esse storage é compartilhado entre Development e Production do mesmo projeto.
- Para testes do módulo, preferir adapter mock/local sem fallback para R2/App Storage. Alternativa: bucket R2 exclusivo de desenvolvimento, com credencial/escopo de teste e nome/ID distinto, após autorização explícita do owner. Não copiar objetos de produção.
- A desativação ainda não foi aplicada: exigiria mudança de configuração/código e o bloqueio desta sprint limita a entrega a documentos de análise.

### 4. Segredos e configurações

- Conferir apenas nomes e escopos no painel, sem revelar valores em chat, logs ou documentos.
- `SESSION_SECRET`, `NEON_DATABASE_URL` e `DATABASE_URL` aparecem como existentes na verificação de metadados; isso não mostra seus valores nem prova que as versões dev/prod sejam diferentes.
- Variáveis não sensíveis como provider e nome do bucket devem ter configuração de teste própria; atualmente `CLOUDFLARE_R2_BUCKET` e `PROCUREMENT_STORAGE_PROVIDER` estão em `shared`.
- Credenciais de Cloudflare/Resend/OIDC devem ser de sandbox ou ficar indisponíveis no contexto de teste; nunca reutilizar credenciais produtivas em scripts automatizados.
- Alterações só após o responsável confirmar o escopo, usando Replit Secrets/Configurations ou Production app secrets conforme o ambiente. Não modificar agora.

### 5. Integrações e scripts

- Inventariar conectores: Neon/PostgreSQL, Replit App Storage, Cloudflare R2, Replit OIDC, Resend e demais integrações citadas no projeto.
- Injete adaptadores fakes em testes; não enviar e-mail, notificação, evento, arquivo ou chamada a serviços externos.
- Não executar `db:push`, `procurement:notify`, testes E2E ou testes com banco/storage até revisar os scripts e comprovar que apontam apenas a recursos descartáveis.
- A verificação estática encontrou comandos com potencial de escrita/efeito externo; nenhum foi executado.

## Ordem de revalidação

1. Owner confirma/seleciona os recursos de Development no painel Replit e a configuração efetiva, usando somente identificadores não secretos.
2. Owner confirma que Production tem banco e sessão distintos e que nenhuma URL/credencial produtiva é usada pelo Project Editor.
3. Owner bloqueia o bucket R2 de produção em desenvolvimento e aprova um mock ou bucket de teste separado; App Storage compartilhado não é usado para prova de isolamento.
4. Integrações ficam desabilitadas ou simuladas no desenvolvimento e os scripts recebem allowlist segura.
5. Revalidar os itens de `40`. Só executar testes de escrita após todos os recursos estarem demonstravelmente isolados e autorizados.

Se qualquer recurso continuar inconclusivo, manter **BLOCKED** e não iniciar a Fase B.
