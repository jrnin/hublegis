# 81 — B3-B.3A: plano de homologação

## Resultado e limites

Preparação e inventário estático concluídos. **B3-B.3B: BLOCKED. B3-C: não iniciada.** Nenhum login real foi executado. Não se declara homologado o fluxo OIDC da aplicação.

Os 11 checks estáticos desta etapa confirmaram o inventário; não validaram comportamento do provedor ou permissões efetivas. A execução não aderiu integralmente à restrição de não consultar escopo Production: houve a consulta de metadados de configuração descrita no relatório 79, sem valores secretos ou acesso ao runtime/banco. Não houve alteração produtiva.

## Matriz dos critérios de segurança

| Critério | Estado atual | Evidência necessária para aceite futuro |
|---|---|---|
| 1. Issuer de teste isolado | BLOCKED | Replit Auth não documenta ambientes Development/Production separados; não foi confirmado issuer exclusivo |
| 2. Client de teste isolado | BLOCKED | Código usa `REPL_ID`; não há client dedicado, e a documentação não confirma tenant de teste separado |
| 3. Redirect exclusivo | BLOCKED | URI exato de Development registrado e validado contra allowlist |
| 4. Identidade sintética autorizada | BLOCKED | Aprovação expressa do par issuer/subject e prova de que não é identidade pessoal/produtiva |
| 5. Banco Development confirmado | BLOCKED | Configuração nominal `heliumdb` não basta; confirmação efetiva somente quando autorizada. Harness inicial não usa banco |
| 6. Sessão Development isolada | PASS estático | Memória, segredo efêmero e cookie separado; ciclo OIDC real e atributos HTTPS ainda pendentes |
| 7. Ausência de privilégios automáticos | BLOCKED | Emendas não cria grants nesse adapter, mas o callback persistente usa defaults legados de usuário; exigir store sintético sem privilégios |
| 8. Ausência de gravação produtiva | BLOCKED para callback real | Harness sem repositório/DB, ou destino efetivo confirmado sob autorização; não confiar apenas no modo |
| 9. Logs sem credenciais | BLOCKED para fluxo completo | Sem logs diretos de tokens no adapter; ainda avaliar/sanitizar erros de storage, middleware e biblioteca em ensaio controlado |
| 10. Logout/invalidação verificáveis | BLOCKED | OIDC logout atual não destrói explicitamente a sessão/cookie; teste de e-mail anterior não cobre esse caminho |

**FAIL atual de isolamento:** executar o callback existente como ensaio “sem usuários” chamaria `storage.upsertUser`. Deve ser impedido, não simplesmente evitado por convenção.

## Dependências externas e decisões pendentes

- Responsável pelo provedor disponibilizar issuer e client exclusivos de homologação, sem ativação por esta sprint.
- A documentação atual do Replit Auth informa que ele usa identidades Replit existentes e não separa ambientes Development/Production; a proposta de issuer/client Replit dedicado fica bloqueada enquanto esse recurso não for confirmado.
- Confirmar callback de Development e requisitos de escopos, PKCE, claims e logout desse client.
- Autorizar uma identidade exclusivamente sintética e o tratamento de seus dados.
- Aprovar o harness de memória e, se necessário depois, as adaptações mínimas listadas no relatório 80. Não reaproveitar o bootstrap principal, que faz discovery e leitura de banco.
- Decidir separadamente sobre qualquer persistência em `heliumdb`; ela não é pré-requisito para um teste protocolar em memória.

## Condições para iniciar B3-B.3B

1. Autorização expressa para B3-B.3B, com escopo distinguindo preparação de código, discovery e login sintético. A aprovação desta preparação não os autoriza.
2. Evidências não secretas de issuer/client exclusivos e redirect registrado, sem necessidade de acesso a Production.
3. Identidade sintética designada e aprovada, com nenhum papel/vínculo/grant automático.
4. Estratégia de usuários/sessões e adaptações aprovadas, com preflight que falhe fechado antes de conectar.
5. Proibição técnica de banco/e-mail no harness inicial; se houver mudança para persistência, nova autorização e prova de destino precedem qualquer escrita.
6. Plano aprovado de erros sanitizados, logout local, invalidação e limpeza.

## Sequência futura proposta — não executada

1. Revisar evidências e executar preflight offline que só reporte flags, nunca credenciais/identificadores pessoais.
2. Sob a autorização específica, preparar configuração/adapter isolados e testes negativos: ausência/divergência de issuer/client/redirect, identidade não permitida, publicação, grants e tentativa de persistência/e-mail devem ser rejeitados.
3. Só então autorizar discovery e protocolo contra o issuer de teste. Separar claramente esse resultado da homologação do callback real.
4. Se autorizado, realizar um login da identidade sintética, verificar sessão/negação de permissões e ausência de escrita externa.
5. Exercitar erros, expiração/refresh conforme o escopo aprovado e logout; comprovar que cookie antigo não restaura autenticação.
6. Destruir stores efêmeros, confirmar ausência de dados persistidos e produzir relatório sanitizado. Não iniciar B3-C.

## Evidência operacional posterior — B3-B.3B

A consulta somente-leitura ao banco Replit **Development** retornou `heliumdb`. O código do app usa `DATABASE_URL`, valida host/nome em `assertDatabaseConnection` e verifica `current_database()` no startup antes de continuar. O callback encaminha criação/atualização de usuário ao mesmo singleton `db` via `storage.upsertUser`. Isso identifica o destino Development sem confirmar Production.

Production permanece deliberadamente não consultada; a afirmação de que seu banco é `neondb` não foi verificada nesta etapa.

## Arquivos e validação desta etapa

Criados somente os relatórios 79, 80 e 81. Callback, autenticação, configurações de ambiente, banco e serviços não foram modificados. Asserções estáticas: **11 aprovadas, zero falhas**; regressão anterior: 39 testes, não reexecutada. Não houve instalação, migration, seed, provider/client externo, login, sessão real, e-mail, reinício ou deploy.
