# 83 — B3-B.3B: plano de homologação real

## Estado: BLOCKED — autorização prévia necessária

O pedido atual prepara a homologação, mas proíbe login e cadastro de usuários. Nenhum ensaio real pode começar sem autorização expressa separada.

### Risco que precisa ser aceito ou removido

O Replit Auth usa identidades Replit compartilhadas entre os ambientes do produto, sem issuer/tenant Development isolado. Separar o banco e cookie da aplicação não separa a conta junto ao IdP. Além disso, o callback real chama `storage.upsertUser`, portanto um login real cria ou atualiza uma linha em `users` no Development. O storage atribui `emailVerified=true` a novos usuários; o schema declara defaults `councilor`/ativo. Assim, não existe um login real “sem usuário/persistência” no caminho atual.

## Pré-requisitos de autorização

1. O responsável autorizar explicitamente **um login** de uma conta Replit dedicada que ele próprio indique e controle. Não enviar senha, token ou código de autenticação ao agente.
2. Aprovar, separadamente, a criação/atualização que o callback fará em `users` no `heliumdb`, ou autorizar antes uma adaptação de Development que substitua o repositório por armazenamento sintético. Não modificar o callback produtivo sem autorização.
3. Definir como impedir papéis/privilégios reais; não aceitar automaticamente os defaults `councilor` e `isActive=true`. A conta não deve receber vínculo ou grant de Emendas.
4. Confirmar o domínio/callback Development pretendido e aceitar que Replit Auth não separa seu issuer, client nem usuários por ambiente. Não abrir nem testar o ambiente Production.
5. Definir limite de execução: uma conta autorizada, uma rodada, sem e-mail, sem migrations, sem deploy e sem outras mutações.

Sem esses itens, não pedir senha/OTP, abrir `/api/login`, disparar discovery, acessar o callback ou criar usuário.

## Alternativa isolada sem login real

Se a autorização para persistência ou uso de conta ainda não existir, manter apenas os testes sintéticos atuais. Um teste futuro do callback exige um seam de teste (repositório/session provider injetáveis) ou harness isolado. Isso é uma mudança em código e requer autorização separada; não é equivalente à validação do Replit Auth real.

## Roteiro somente após autorização

1. Reconfirmar Development e `heliumdb` com operação somente-leitura; sem abrir Production.
2. Revalidar o diff e garantir que nenhuma alternativa de persistência/sessão ou callback produtivo foi introduzida.
3. Antes do login, comunicar a operação exata e aguardar confirmação expressa.
4. Após a confirmação, iniciar apenas a janela autorizada, autenticar a conta indicada e observar o único callback.
5. Verificar a escrita autorizada/identidade, role e grants efetivos sem expor claims, cookies ou tokens.
6. Exercitar logout OIDC e confirmar que sessão/cookie anterior não autentica novamente. Se o código não destruir a sessão, parar e relatar; não corrigir implicitamente.
7. Não remover dados ou alterar privilégios após o teste sem autorização específica.
8. Emitir relatório sanitizado e encerrar. Não avançar para B3-C.

Issuer/audience/state/nonce só podem ser declarados aceitos após prova de comportamento do fluxo/estratégia; os testes locais atuais apenas cobrem contratos sintéticos alheios ao callback OIDC.
