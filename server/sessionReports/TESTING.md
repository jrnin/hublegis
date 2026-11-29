# Atas: testes de concorrência

Execute `npm run test:session-reports` para rodar a suíte completa ou
`npx tsx --test server/sessionReports/minutesConcurrency.test.ts` para rodar
somente as disputas entre conexões independentes.

## Isolamento

- Requer Node.js, dependências do projeto e os executáveis PostgreSQL
  `initdb` e `pg_ctl` no PATH do shell de login. O módulo `postgresql-16`
  já está declarado no projeto. Execute como usuário não root.
- Cada cenário inicializa um cluster descartável em diretório temporário
  privado, acessível somente por socket Unix, sem porta TCP.
- Não usa configurações de conexão da aplicação, serviços externos, arquivos
  no R2, sessões reais ou fixtures persistentes em Development.
- O encerramento fecha as conexões, para o servidor e remove o diretório,
  inclusive quando uma asserção falha. Se o processo for encerrado à força
  pelo sistema, seus recursos temporários podem sobreviver até o ambiente
  ser reiniciado.
- A ausência dos executáveis ou dos bloqueios esperados reprova o teste;
  não há substituição por PGlite nem cenário ignorado.

## Garantias verificadas

Os testes exercitam o SQL real de `SessionMinutesRepository`, com as migrações
reais do fluxo e dados inteiramente sintéticos. Cada participante possui um
`pg_backend_pid()` diferente. Antes de liberar o vencedor, os cenários conferem
em `pg_stat_activity` e `pg_blocking_pids()` que as operações concorrentes
estão bloqueadas dentro do PostgreSQL.

- Aprovações, assinaturas e publicações com comandos distintos avançam uma
  única revisão e registram um único ato.
- Reenvios do comando original, inclusive por nova conexão após uma resposta
  descartada, mantêm histórico, revisão e IDs dos documentos.
- Publicações simultâneas com o mesmo identificador de requisição criam
  exatamente uma ata e um relatório. Uma operação já iniciada pode receber
  conflito por manter seu snapshot anterior; repetir o comando imutável
  depois do commit recupera o resultado.
- A assinatura corresponde ao hash recalculado do texto, versão e snapshot
  aprovados; assinar não publica documentos.
- Retificações concorrentes criam uma única versão nova, sem herdar aprovação
  ou assinatura, preservando os documentos anteriores e os vínculos entre
  documentos de versões sucessivas.
- Na disputa da retificação com aprovação, assinatura ou publicação, ambas
  as ordens de commit são verificadas. Depois que a nova versão existe, a
  anterior não pode avançar nem alterar a revisão da nova versão.

O teste é de persistência: não simula perda de pacotes HTTP nem chamadas reais
ao armazenamento. O fluxo de interface e recuperação de erro no armazenamento
possui um teste separado em `scripts/test-session-minutes-ui.ts`.
