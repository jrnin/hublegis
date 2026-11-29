# HubLegis — Sprint 2: portal do cidadão, abertura e protocolo

## Resultado e limite da entrega

**Implementação validada em testes PostgreSQL/PGlite; ativação no banco conectado ao preview não confirmada.** O portal público está acessível em `/ouvidoria`, sem login. Uma verificação anterior registrou a aplicação das migrations em um banco confirmado como exclusivo de desenvolvimento. A consulta mais recente deste workspace ao endpoint de configuração retornou HTTP 503; portanto, não se deve presumir que o preview esteja conectado ao mesmo banco ou considerar o recebimento operacional. Nenhum prazo oficial ou destino foi inventado.

As migrations foram testadas em PostgreSQL/PGlite descartável. A aplicação manual em um alvo de desenvolvimento foi registrada anteriormente, mas o estado do banco usado pelo preview precisa ser confirmado diante do HTTP 503 atual. Não houve aplicação em produção. Não há execução automática de migrations no startup, no build ou no post-merge.

Não considerar a Definition of Done operacional satisfeita até cadastrar os prazos oficiais e os destinos e verificar o fluxo nesse ambiente.

## 1. Diagnóstico inicial e preservação

- Sprint 1 lida integralmente; schema, migration, autorização, auditoria e helpers inspecionados antes das alterações.
- Antes de editar, `npm run check` registrou **442 diagnósticos em 46 arquivos**. O resultado foi usado como baseline desta entrega, diferentemente da Sprint 1.
- Não havia portal ou registros de cidadão na árvore de trabalho. A incorporação inicial continha apenas o anexo do escopo, não código da Sprint 2.
- Reutilizados os cadastros administrativos, a autorização funcional, a auditoria append-only e os helpers seguros de protocolo, chave e prazo da Sprint 1.
- Nenhuma mudança em roles globais, criação de contas, senhas, regras legislativas ou autenticação. O portal público não usa contas de cidadãos. Administradores continuam atribuindo usuários existentes.
- `/ouvidoria-esic` continua privado. Somente `/ouvidoria` e caminhos sob `/ouvidoria/` entram no ramo público do roteador; não há teste amplo `startsWith("/ouvidoria")` que abra a tela administrativa.

## 2. Drizzle: divergência mantida isolada

O snapshot inicial e o SQL inicial contêm `legislative_activities.needs_approval`, enquanto o schema atual contém `situacao`. Isso é divergência da baseline inicial em relação à evolução do modelo legislativo, não uma renomeação demonstrada. A Sprint 1 também não produziu um snapshot reconciliado.

Não foi possível inferir com segurança uma renomeação, sua semântica ou a situação da produção. Nenhum snapshot antigo foi sobrescrito e nenhuma geração automática que pudesse aceitar a renomeação foi executada. A Sprint 2 utiliza SQL aditivo independente, registrado no journal. Antes de futuras gerações automáticas, é necessário reconciliar a baseline completa com os bancos efetivos, não aceitar prompts de rename.

## 3. Schema e migration

`migrations/0002_ouvidoria_citizen_portal.sql` acrescenta:

| Estrutura | Finalidade |
| --- | --- |
| `ouvidoria_manifestations` | Registro operacional compartilhado pelos dois domínios; UUID interno, protocolo único, estado inicial, descrição, modo de identificação, solicitação de prioridade, datas de prazo, snapshot e versão inicial 1. |
| `ouvidoria_manifestants` | Nome, e-mail e telefone opcionais conforme identificação, separados do registro operacional; privacidade reconhecida e e-mail ainda não verificado. Uma pessoa por registro identificado. |
| `ouvidoria_access_keys` | Somente SHA-256 da chave, nunca plaintext. |
| `ouvidoria_priority_requests` | Motivo e estado `PRIORITY_REQUESTED`; sem concessão automática. |
| `ouvidoria_timeline_events` | Eventos próprios, com `is_public` explícito; separados da auditoria. |
| `ouvidoria_public_rate_limits` | Contadores temporários compartilhados entre instâncias, com bucket HMAC e expiração. |

A configuração de protocolo ganha `privacy_policy_url`, opcional e editável pelo administrador do módulo na tela existente. Apenas HTTPS é aceito na API administrativa e exposto ao portal.

Há FKs, unicidade de protocolo e relações de identificação/prioridade, limites de descrição e motivo, restrição de identificação e-SIC, validação de hash e FK composta para estado/domínio. O cidadão não pode editar o registro depois do envio. A equipe pode mudar somente o estado por uma transição configurada; a atualização compara o estado anterior e incrementa a versão.

**Aplicação:** antes de usar ou aplicar migrations, confirme qual banco está conectado ao preview e verifique seu estado, pois o registro anterior de aplicação em desenvolvimento diverge do HTTP 503 observado agora. Em um destino confirmado e com backup, aplique primeiro `0001_ouvidoria_esic_foundation.sql` e depois `0002_ouvidoria_citizen_portal.sql`, em transação/fluxo aprovado. Não reaplique sem verificar o estado e não use `db:push` para reconciliar automaticamente o schema legislativo.

**Rollback:** falhas de registro fazem rollback integral, testado inclusive após inserções parciais internas. Não foi criado rollback estrutural destrutivo da Sprint 2: remover tabelas/colunas com registros exige avaliação de dados, backup e autorização específica. O rollback da Sprint 1 não deve ser executado depois da Sprint 2 sem essa avaliação.

## 4. Persistência transacional

O driver existente é Neon HTTP, mantido sem trocar banco ou transporte. O serviço faz uma leitura preparatória para reutilizar o gerador de protocolo/chave e `calculateBaseDeadline` da Sprint 1. Credenciais são produzidas apenas em memória antes da chamada atômica.

Na verificação do banco real, o driver falhou ao decodificar algumas consultas vazias por falta de metadados das colunas. O adaptador público passou a utilizar um envelope JSON agregado que sempre retorna uma linha, mesmo quando a lista está vazia. Respostas inválidas continuam falhando explicitamente. A escrita de auditoria usa CTE no nível superior com envelope equivalente. A correção é restrita ao módulo, sem alterar o transporte ou os consumidores legislativos.

Uma única chamada `SELECT ouvidoria_register_manifestation(...)` executa a função PostgreSQL transacional. Ela revalida tipo ativo/domínio, permissão de não identificação, unidade, assunto, vínculo, categoria e vínculo, configuração de protocolo, regra vigente e resultado de prazo. As configurações selecionadas são bloqueadas para leitura durante a operação. O snapshot é construído no banco. Mudanças detectadas entre a preparação e a gravação causam rejeição/repetição limitada, em vez de aceitar a decisão antiga.

A função insere manifestação, pessoa somente se identificada, hash da chave, prioridade quando solicitada, timeline inicial pública e auditoria. Qualquer falha desfaz todos esses efeitos. Ela retorna o comprovante por SELECT, sem depender de resultados DML `RETURNING` do driver. Não há registros parciais em cada etapa do formulário.

Colisões de protocolo e mudança de configuração recebem até três tentativas internas seguras. Outros erros não são repetidos silenciosamente. O navegador impede envio simultâneo e não faz retry automático de um POST com resultado de rede incerto; nesse caso orienta a não reenviar imediatamente.

## 5. API pública

| Método | Endpoint | Resultado |
| --- | --- | --- |
| GET | `/api/public/ouvidoria/config` | Tipos ativos e regras públicas de identificação/recebimento, unidades aptas, política de privacidade e anexos desativados. |
| GET | `/api/public/ouvidoria/types` | Tipos públicos ativos, sem configuração administrativa. |
| GET | `/api/public/ouvidoria/units` | Unidades ativas com assunto ativo vinculado. |
| GET | `/api/public/ouvidoria/units/:id/subjects` | Assuntos e categorias ativos, vinculados ao destino solicitado. |
| POST | `/api/public/manifestations` | Registro final e comprovante com protocolo e chave, exibida uma única vez. |
| POST | `/api/public/manifestations/lookup` | Consulta somente por protocolo + chave; campos mínimos e timeline pública. |

O módulo administrativo e a fila de atendimento usam a rota autenticada `/ouvidoria-esic`; a fila e os detalhes ficam na aba **Manifestações** para quem possui papel de atendimento. A API de equipe fica sob `/api/ouvidoria-esic/staff/manifestations`. O servidor restringe filas e detalhes por papel funcional, domínio e unidade vinculada; valida cada transição na máquina configurada e registra a mudança na auditoria. Notas internas permanecem na auditoria, enquanto notas públicas também entram na timeline lida pelo cidadão. A rota `/manifestacoes` é um alias que encaminha para o portal `/ouvidoria`.

IDs de referências aparecem apenas onde necessários para selecionar e validar cadastros. A consulta não retorna IDs internos, identidade, descrição operacional, responsável, comentários internos, audit log, hash ou snapshot.

Erros têm `{ error: { code, message } }`, sem SQL, stack ou causa do driver. Chave inválida, protocolo inexistente e consulta sem chave recebem a mesma mensagem/status: `404 NOT_FOUND`, “Não foi possível localizar uma manifestação com os dados informados.”

## 6. Páginas e componentes

- `/ouvidoria`: escolha de Ouvidoria ou e-SIC e acesso à consulta; `/manifestacoes` encaminha para esta página.
- `/ouvidoria/nova/OUVIDORIA`: wizard Tipo → Identificação → Destino → Manifestação → Anexos → Prioridade → Revisão → Confirmação.
- `/ouvidoria/nova/ESIC`: seleção automática do único tipo configurado, depois Identificação → Destino → Pedido de informação → Anexos → Prioridade → Revisão → Confirmação. Havendo mais de um tipo oficial, é acrescentada a escolha explícita.
- `/ouvidoria/consultar`: protocolo e chave; situação, data, destino, prazo persistido e timeline pública.
- Componentes focados em `client/src/public/ouvidoria`: Home, Wizard, Confirmation e Lookup, com contrato/API e helpers compartilhados.
- Campo de descrição isolado como etapa, sem transcrição ou dependência de áudio.
- Referências são carregadas de APIs reais; voltar mantém os dados. Trocar unidade/assunto limpa escolhas incompatíveis. Trocar serviço não reutiliza o estado de outro wizard.
- Revisão exige ação explícita de registro. Configuração indisponível ou ausência de regra/destino bloqueia recebimento.
- Comprovante HTML imprimível e baixável, com escape de texto, cópia da chave e consulta imediata em memória; nenhuma nova biblioteca de PDF.
- Links de navegação pública e do botão Ouvidoria do rodapé direcionam ao portal. O rodapé foi ajustado para não criar rolagem horizontal no celular.

## 7. Identificação e minimização

Identificada: nome, e-mail confirmado no formulário, telefone opcional, ciência das informações de privacidade e política da entidade quando configurada. Backend normaliza espaços e e-mail e valida novamente. A confirmação de e-mail digitada não significa verificação da caixa postal; `email_verified_at` permanece vazio.

Não identificada: somente Ouvidoria, quando o tipo permite e não exige identidade. UI limpa os campos pessoais e não os envia; backend rejeita payload que tente associá-los. Nenhum manifestante é criado, nenhum nome artificial “ANÔNIMO”, IP ou user-agent é armazenado na pessoa/auditoria. Não se promete anonimato técnico absoluto; o relato em texto ainda pode conter identificação informada voluntariamente.

CPF/documento não são coletados nesta Sprint: não existe necessidade/configuração oficial estabelecida. Telefone é opcional. Não há checkbox genérico de “aceito a LGPD”.

## 8. Protocolos, chave, prazo e timeline

- Protocolo utiliza obrigatoriamente o helper CSPRNG existente, com prefixo/alfabeto/tamanho da configuração, UUID como PK e UNIQUE no código público. Não é sequencial nem credencial suficiente para consulta.
- Chave independente: 32 bytes aleatórios, base64url de 43 caracteres, hash SHA-256. Nunca entra no banco, audit, logs ou analytics em plaintext.
- Chave exibida somente na confirmação; estado React, sem URL, localStorage ou sessionStorage. Consulta imediata transfere a chave só em memória, consumindo-a. Após sair da confirmação a chave não reaparece por voltar no histórico. O download deliberado do cidadão contém a chave e deve ser guardado com segurança.
- Prazo utiliza o helper da Sprint 1 e regra vigente mais específica por tipo, com fallback ao domínio. Persiste datas e snapshot de versão, dias, justificativa e política de extensão. Não se presume prazo legal sem cadastro.
- O helper existente soma dias corridos de 24 horas; não implementa feriados ou dias úteis. O administrador deve confirmar que essa política atende à norma aplicável antes da abertura. A exibição usa dias civis em `America/Sao_Paulo` (“Vence hoje”, dias restantes/vencidos) a partir da data oficial persistida, sem substituí-la.
- Evento inicial `MANIFESTATION_CREATED`, descrição “Manifestação registrada.”, público. Eventos internos não aparecem na consulta. A auditoria continua append-only e separada.

## 9. Anexos: não habilitados

Storage e middlewares atuais foram inspecionados. Há nomes aleatórios e rotas privadas/públicas, mas o fluxo de URLs assinadas utiliza MIME declarado pelo cliente e tamanho provisório zero; ele não demonstra inspeção de bytes, SHA-256, cota agregada por manifestação e vínculo privado com a credencial pública do cidadão.

Reutilizar isso sem completar esses controles permitiria upload sem a validação exigida. Conforme a alternativa autorizada no escopo, **upload e download de anexos não foram implementados nesta Sprint**. A interface e o contrato apresentam o recurso explicitamente indisponível, com etapa própria; a API rejeita qualquer anexo. Nada é salvo no PostgreSQL como binário e nenhuma rota existente de arquivo é aberta ao cidadão.

A abstração `PublicAttachmentStorage`, em `server/ouvidoriaEsic/publicAttachmentStorage.ts`, define staging privado com validação de bytes, limites, MIME real, nome normalizado, SHA-256, ownership temporário e expiração, leitura após autorização e descarte de temporários. **Não há adapter registrado ou implementação fingindo validar arquivos.** A associação dos metadados ao registro deverá permanecer na operação atômica do repositório.

Pendência: storage privado dedicado, ownership de upload temporário, inspeção real de extensão/MIME, limites individuais/quantidade/total, SHA-256 e autorização de leitura/associação na transação. Áudio e vídeo também permanecem desabilitados.

## 10. Segurança, antiabuse e acessibilidade

- Zod estrito: rejeita mass assignment, campos administrativos, referências malformadas, anexos e honeypot preenchido.
- SQL parametrizado e allowlist de saída. Relatos são tratados como texto; React faz escape e o HTML baixado também. Não há `dangerouslySetInnerHTML`.
- Limite de JSON **32 KiB** antes do parser legado de 50 MB; formatos não JSON são rejeitados antes do parser legado, inclusive URL-encoded. Descrição 20–10.000 caracteres; motivo de prioridade 8–2.000 no backend.
- Rate limiting no banco, compartilhado entre instâncias: **5 tentativas de registro e 20 de consulta por origem/15 minutos**, buckets independentes e `Retry-After: 900`. Bucket é HMAC com o segredo de sessão existente, sem IP plaintext; rows expiram. Usa `req.ip` conforme a política de proxy já existente, sem confiar diretamente no header enviado pelo cliente. NAT compartilhado pode compartilhar esse limite.
- Honeypot fora da navegação de teclado e da árvore acessível. Preparação para proteção futura sem adicionar CAPTCHA externo.
- Todas as respostas públicas são `no-store`, `no-referrer` e `nosniff`. Erros de parsing também recebem requestId. O logger global não serializa respostas de criação/consulta; exceções públicas registram apenas o requestId, nunca a causa que poderia incluir parâmetros SQL.
- Auditoria: criação, consulta bem-sucedida e falha; falhas não armazenam protocolo fornecido, chave ou identidade. IP/user-agent não entram nessa auditoria. Tentativas já bloqueadas pelo rate limit não alimentam uma auditoria ilimitada.
- Labels, erro associado ao campo, foco em etapa/erro, navegação sem mouse, limites de entrada, touch targets e tratamento de indisponibilidade. Nenhum novo serviço externo de fontes foi introduzido.
- Verificados fluxos de 390, 768 e 1280 px, inclusive ausência de rolagem horizontal. Isso não equivale a certificação completa WCAG 2.2 AA.

## 11. Verificações

| Verificação | Resultado |
| --- | --- |
| `npm run test:ouvidoria-esic` | **46/46 aprovados**: registro e consulta públicos com PostgreSQL/PLpgSQL em memória, protocolo único, hash da chave, anonimato, prazos, auditoria, segurança HTTP, além de atendimento de equipe com escopo por unidade e transições no PostgreSQL/PGlite. |
| `npm run test:activities` | **3/3 aprovados**, regressão de cache legislativo. |
| `npm run test:ouvidoria-e2e` | **3/3 fluxos completos aprovados** sem mouse, com UI de build real + API real + PostgreSQL em memória: celular sem identificação, tablet e-SIC, desktop identificado/prioridade, revisão, registro, download, consulta e remoção da chave da UI/storage. |
| `npm run check` antes | **442 diagnósticos, 46 arquivos**. |
| `npm run check` depois | **442 diagnósticos, 46 arquivos; nenhum nos arquivos de Ouvidoria/e-SIC.** O check global continua reprovado por diagnósticos existentes em outros arquivos. |
| `npx tsc --project scripts/tsconfig.ouvidoria-tests.json` | **Aprovado, zero erros**, incluindo os testes de PostgreSQL e o harness E2E, que são excluídos do check global existente. |
| `npm run build` | **Aprovado**; avisos de Browserslist e bundle grande. |
| `git diff --check` | Aprovado. |
| Preview público | Portal acessível sem login; screenshots e testes de navegador. |
| Administração sem sessão | API de configuração respondeu **401**, sem abrir o RBAC. UI administrativa autenticada não foi verificada visualmente. |
| Banco conectado ao preview | A consulta mais recente à configuração pública retornou **503**. O histórico registra uma aplicação anterior em banco de desenvolvimento; confirme se é o mesmo destino antes de considerar o fluxo ativo. Produção não foi alterada. |

O harness E2E não inicia o servidor completo de produção, não altera auth e não acessa seu banco; a parte legislativa do layout recebe fixtures apenas no teste. Valores de prazo e pessoas desses testes são exclusivamente fictícios, não seeds legais do aplicativo.

Os logs do workflow também mostraram erros `Neon processQueryResult` em rotas legadas de notícias, eventos e atividades. Essas rotas e suas regras não foram modificadas; os testes legislativos disponíveis passaram. Não houve baseline de execução dessas rotas capturado antes da Sprint 2, portanto não se afirma que essas falhas sejam comprovadamente preexistentes nem que todos os módulos autenticados tenham sido verificados ponta a ponta. A situação exige diagnóstico separado.

## 12. Ativação e pendências / Sprint 3

1. A aplicação de migrations em um banco exclusivo de desenvolvimento foi registrada anteriormente. Confirmar que é o banco conectado ao preview e investigar o HTTP 503 antes de considerar o portal liberado.
2. Configurar unidades, vínculos, categorias, prazos oficiais e política de privacidade, sem presumir valores legais.
3. Reexecutar os fluxos e testes nesse banco; revisar políticas de calendário, proxy, rate-limit/NAT, privacidade, retenção e disponibilidade antes de liberar cidadãos.
4. Solicitar autorização específica para aplicação no banco publicado, quando cabível; não há aplicação automática em produção.
5. Próxima Sprint: ação de prorrogação justificada com histórico e armazenamento privado de anexos. A triagem e as transições básicas com RBAC estão implementadas. Recursos e-SIC, IA, speech-to-text, WhatsApp, dashboards e relatórios avançados não foram implementados.
6. Resolver a divergência de snapshots e investigar os erros de driver das rotas legadas fora desta Sprint.
