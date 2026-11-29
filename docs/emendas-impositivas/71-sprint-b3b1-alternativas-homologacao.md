# 71 — B3-B.1: alternativas de homologação

**Recomendação para a próxima preparação: Alternativa C, primeiro, para validar o contrato de identidade, middleware e política com usuário sintético injetado somente em testes.** Ela não equivale à homologação OIDC. Para validar o fluxo completo de login, sessão federada, renovação e logout OIDC, a Alternativa A seria a preferida somente depois de confirmar um client/issuer de teste realmente isolado e autorizar as alterações de preparação. Nenhuma alternativa foi habilitada nesta sprint.

## Comparação

| Alternativa | Esforço | Isolamento e manutenção | Cobertura | Limitações/condições |
|---|---|---|---|---|
| **A — Provedor OIDC de homologação** | Médio; configurar issuer/client de teste, redirects e segredos Development exclusivos; adaptar a seleção de config para não poder cair em produção | Bom se provider, tenant/client, contas e redirects forem dedicados e verificados; mantém protocolo real | Mais alta: authorization code, state/nonce/PKCE conforme biblioteca, callback real, claims, sessão federada, renovação e logout | O código atual usa `ISSUER_URL`/`REPL_ID` e domínios globais; o isolamento e o cadastro do client não foram confirmados. Callback grava `users`, tokens podem aparecer em logs e rotas de identidade também escrevem. Requer remediações/guardas e identidade sintética aprovada antes de executar qualquer login. |
| **B — Simulador OIDC apenas para testes** | Alto; implementar servidor de discovery/JWKS/authorization/token/end-session compatível e harness restrito | Isolado se escutando somente em processo/loopback de teste, sem exposição pública, sem credenciais e com bloqueio de rede/Production; exige manutenção compatível com protocolo e biblioteca | Pode cobrir callback OIDC, correlação/state/nonce, sessão e logout simulados. Não homologa interoperabilidade com o provedor real | Superfície própria de segurança; servidor improvisado pode aceitar fluxos incorretos. Não pode ser inicializado no app compartilhado nem ativado por header/querystring. Requer escopo e revisão específicos. |
| **C — Identidade injetada em testes** | Baixo a médio; harness de aplicação isolado com provider/identidade falsos e fixtures em memória | Melhor isolamento inicial: sem rede OIDC, sem client secret, sem conta, sem banco ou usuário real; código de teste explícito | Exercita resolução/validação do usuário, middleware de autorização, contextos, escopos, negações e, se o harness usar store efêmero, ciclo de sessão/logout sintético | Não testa discovery, autenticação com provedor, token exchange, claims emitidas pelo issuer, renovação real nem interoperabilidade. Resultado deve ser rotulado como teste de integração com identidade injetada, não homologação completa OIDC. |

## Guardas obrigatórios em qualquer próxima execução

- APP_RUNTIME_MODE deve estar explicitamente em Development/teste e o runner deve falhar fechado fora desse modo.
- Proibir conexão de rede a Production e verificar `current_database`/target antes de qualquer escrita prevista.
- Usar identidade sintética e nenhum usuário real; sem notificações/mensagens reais.
- Nunca habilitar RBAC operacional enquanto os perfis/regras estiverem pendentes de homologação.
- Proteger a execução contra callback `/api/callback` ou `/api/auth/user` escrevendo em `users`; preferir isolamento efêmero ou transação/rollback validado.
- Remover logs de objetos de usuário e garantir que tokens/claims sensíveis não sejam impressos.
- Não compartilhar client secret, cookies ou tokens em console, arquivos, screenshots ou relatórios.
- Configurar redirects somente para origem privada de teste previamente confirmada.
- Testar login/sessão/logout apenas no alcance da alternativa: C cobre identidade/sessão simuladas; somente A testa o provedor real. OIDC real não deve ser alegado após C ou B.

## Escolha proposta

Começar com C porque entrega segurança de autorização integrada e negações de escopo sem executar código OIDC que hoje grava usuários ou registra `req.user`. Se os responsáveis pedirem homologação federada completa, preparar A em uma etapa separada após confirmação documentada do provedor e client dedicados, revisão de logs/callback/escritas e autorização expressa. Não criar o simulador B salvo se um issuer de testes não puder ser disponibilizado e houver autorização para manter essa infraestrutura.
