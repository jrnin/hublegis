# 72 — B3-B.1: plano de execução proposto

**Status: plano para aprovação. Nenhuma homologação operacional foi iniciada.**

## Recomendação por etapas

### Etapa 0 — Pré-condições de segurança

1. Responsável técnico confirma qual é o provider/client de Development, issuer efetivo, redirects registrados e conta sintética dedicada, sem copiar segredos para relatórios.
2. Revisar e autorizar separadamente remoção/redação de logs que imprimem `req.user`, pois a sessão OIDC contém tokens.
3. Definir como impedir escritas do callback e `/api/auth/user` em identidades persistentes durante o teste: preferir banco/fixture efêmero isolado; não assumir que rollback externo protege callbacks HTTP.
4. Confirmar que a matriz RBAC segue sem grants até existir homologação institucional.
5. Bloquear execução se qualquer etapa apontar para Production, domínio público não aprovado, ou store persistente não isolado.

**Gate:** sem evidência dos itens 1–4 e autorização expressa para a próxima etapa, encerrar BLOCKED sem login e sem chamadas de rede.

### Etapa 1 — Alternativa C (recomendada para primeiro teste de integração)

1. Criar harness exclusivamente em testes, fora do startup e das rotas instaladas do aplicativo.
2. Injetar identidade sintética em memória e usar armazenamento de sessão efêmero isolado, sem OIDC/rede/segredos.
3. Ensaiar sessão sintética, persistência apenas no store efêmero, expiração e logout; verificar cookie/store são invalidados no harness.
4. Cobrir identidade ausente, vínculo e contexto, município/org/resource, permissões explicitamente configuradas e negação padrão.
5. Provar que nenhuma escrita chega a `users`, tabelas Emendas ou sessões persistentes e que nenhum token é registrado.
6. Relatar como **integração com identidade injetada**, sem alegar OIDC, client, issuer, token exchange ou callback homologados.

### Etapa 2 — Alternativa A (se homologação OIDC completa for requisitada)

1. Obter autorização expressa específica para preparar configuração e testes OIDC.
2. Confirmar por documentação/configuração de Development, sem expor valores secretos, issuer e client exclusivos de teste; validar redirects privados permitidos.
3. Aplicar seleção de provider/client estritamente limitada ao test harness/ambiente autorizado, com guardas negativas contra Production.
4. Isolar persistence/callback, remover logs sensíveis e revisar o caminho de `/api/auth/user` antes de qualquer login.
5. Com autorização separada para uso da identidade sintética, testar login, callback, state/nonce, sessão, renovação quando necessária e logout em Development.
6. Verificar registros antes/depois e provar ausência de escrita persistente não aprovada; destruir sessão e descartar fixture sintética no escopo isolado.
7. Relatar claramente quais partes foram OIDC real e quais foram simuladas. Não transportar client, usuário, sessão ou segredo para Production.

### Alternativa B

Não recomendada neste momento. Só considerar mediante justificativa e autorização próprias para construir, isolar e manter simulador OIDC compatível em processo privado de teste. Não colocar simulador em porta pública ou no startup normal do projeto.

## Critérios objetivos de aceite

- Um guard testado impede execução fora de Development/teste e qualquer destino produtivo.
- Identidade de teste é explicitamente sintética; não há conta real ou segredo impresso.
- Matriz RBAC pendente continua sem permissões operacionais ativas.
- C: todos os testes de middleware/contexto/sessão simulada/logout isolado passam; nenhum fluxo OIDC é alegado.
- A: além de C, provider/client e redirects de teste confirmados, callback/login/logout/renovação aplicáveis testados, sem egress para Production e sem escrita persistente não autorizada.
- Tokens, cookies e claims sensíveis estão ausentes de logs/artefatos.
- Sessões/cookies de teste inválidos após logout; nenhum dado de teste fica persistido.
- Diagnósticos TypeScript novos: zero; relatório classifica PASS, FAIL ou BLOCKED por critério.

## Decisão atual

Recomendação: C como primeiro teste, após aprovação expressa da etapa de implementação. Homologação OIDC real: BLOCKED até confirmar provider/client e remover os bloqueios identificados. Nesta B3-B.1 não houve código, configuração, usuário, sessão, migration, seed, operação de banco, login, chamada OIDC, acesso a Production ou deploy. B3-B.2 não foi iniciada.
