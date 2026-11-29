# 80 — B3-B.3A: isolamento de identidade

## Decisão proposta — ainda não ativada

Começar uma homologação futura com um **harness isolado de Development**, sem importar `server/index.ts`, `server/routes.ts`, `server/db.ts` ou o repositório persistente. O harness deve usar usuários e sessões em memória, adaptadores de e-mail proibidos e nenhuma concessão institucional.

Isso preserva o fluxo existente, mas homologa inicialmente somente o protocolo/adapter do harness. Não prova o callback completo da aplicação. Para homologar o callback real será necessária autorização adicional para uma adaptação mínima de injeção do repositório e das configurações de teste. Nada disso foi implementado nesta etapa.

## Limite confirmado do Replit Auth

A documentação oficial informa que o Replit Auth usa as contas Replit existentes e **não oferece ambientes Development/Production separados nem diretórios de usuários independentes**. A separação de ambientes e tenant mencionada na documentação de Clerk Auth não se aplica a este projeto.

Portanto, a proposta de um issuer/client Replit Auth exclusivo para teste não está disponível como recurso confirmado. Um Replit account dedicado ainda seria uma identidade real do provedor, não uma identidade sintética local, e não separaria o tenant OIDC entre Development e Production. A aplicação não deve presumir essa separação. Fonte: [Replit Auth — documentação oficial](https://docs.replit.com/features/auth-and-identity/authentication).

## Configurações e evidências necessárias

| Campo | Requisito | Situação |
|---|---|---|
| Issuer | Issuer HTTPS exclusivo de homologação, confirmado pelo administrador do provedor; sem fallback para o issuer normal | Não disponível como isolamento Replit Auth confirmado |
| Client | Registro exclusivo de teste, distinto do produtivo; método de autenticação, PKCE e escopos confirmados | Não disponível como isolamento Replit Auth confirmado |
| Redirect | URI HTTPS exato de Development, registrado no client; sem wildcard e sem host inferido de entrada do usuário | Não confirmado |
| Identidade | Par exato `(issuer, sub)` sintético, autorizado expressamente; sem conta/e-mail pessoal | Não autorizado/provisionado |
| Credencial, se exigida | Somente pelo mecanismo seguro de secrets de Development; nunca em arquivo, relatório, comando ou chat | Não solicitada |
| Sessão | Store e segredo efêmeros, cookie host-only exclusivo de Development e invalidação verificável | Base existente; ensaio OIDC pendente |
| Usuário | Store sintético em memória, sem fallback para `storage`; nenhum vínculo/papel inferido de claims | Adaptação proposta |
| Banco | Sem imports/conexões na primeira homologação. Uso futuro de `heliumdb` exige autorização e confirmação específica | Não autorizado nesta etapa |

### Contrato de fixture local — não é conta de provedor

```json
{
  "issuer": "<issuer-exclusivo-confirmado>",
  "subject": "<subject-sintetico-confirmado-e-autorizado>",
  "synthetic": true,
  "memberships": [],
  "grants": [],
  "persistence": "memory-only",
  "emailDelivery": "forbidden"
}
```

Os campos acima são placeholders, não identificadores confirmados. Nenhuma identidade foi registrada ou autorizada para login. A fixture serve somente a testes locais que não simulam uma identidade OIDC confiável. Não associar a fixture ao usuário sintético usado anteriormente em testes de persistência: aquela autorização era transacional e não permitia autenticação.

## Barreiras obrigatórias antes de qualquer chamada OIDC futura

1. Exigir Development explícito e rejeitar contexto de publicação; `NODE_ENV=development` sozinho não basta.
2. Não declarar o Replit Auth isolado de Production. A separação de host/cookie/banco da aplicação não separa o provedor nem a identidade Replit.
3. Rejeitar placeholders, configuração ausente e fallback ao issuer/client corrente.
4. Restringir qualquer conexão de rede ao issuer de teste previamente autorizado. Não buscar avatares ou outros URLs recebidos em claims.
5. Conferir `(issuer, sub)` sintético antes de criar usuário/sessão de aplicação. Não usar e-mail como autorização nem traduzir claims de perfil em privilégios.
6. Usar store de usuários/sessões em memória, sem credenciais/conexões de banco no harness. A memória de sessão atual, sozinha, não resolve a escrita de `users`.
7. Proibir entrega real de e-mail e qualquer grant/vínculo automático. Autenticação não equivale a autorização institucional; Emendas continua deny-by-default.
8. Minimizar dados de sessão; não imprimir tokens, claims, e-mail, cookie, code, URL com query ou erro bruto de provedor/storage.
9. Verificar logout local e invalidação do identificador antigo, não apenas redirecionamento ao provedor.
10. Ao terminar, destruir stores e remover material efêmero; relatórios contêm apenas resultados e aliases sintéticos.

## Eventual persistência em heliumdb

Não prevista para o primeiro ensaio e não autorizada aqui. Se for necessária posteriormente:

- Confirmar host e nome configurados e a identidade efetiva do banco, por procedimento explicitamente autorizado. A presença de `DEV_DATABASE_NAME=heliumdb` não comprova o destino.
- Demonstrar separação do destino produtivo e bloquear `neondb`, divergências e fallbacks.
- Autorizar especificamente qualquer escrita em `users`, além das tabelas do módulo; não reutilizar permissões de fixtures anteriores.
- Definir transação/rollback, limites e verificação de limpeza antes de permitir callback com persistência.

## Adaptações mínimas propostas — não aplicadas

- Permitir fornecer configuração de teste explícita em um caminho exclusivamente Development, sem substituir `REPL_ID`/issuer no caminho produtivo.
- Injetar repositório de identidade sintético e validação de subject antes do upsert; proteger contra colisões de subject entre issuers.
- Sanitizar falhas do adapter/harness antes de chegar a logs/respostas.
- Criar caminho de logout de homologação com destruição da sessão e limpeza correspondente de cookie; não tratar o logout por e-mail como prova do OIDC.
- Confirmar atributos Secure/SameSite e escopos mínimos no domínio HTTPS de Development.

Qualquer alteração do callback ou da integração existente depende de nova autorização. Não foi criado provider, client externo, endpoint, sessão ou tela. Uma mudança de provedor para obter tenants separados seria uma decisão de arquitetura distinta, fora do escopo e sem autorização.
