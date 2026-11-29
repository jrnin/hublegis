# Sprint C1.2 — Interface de cadastro e gestão

**Data:** 2026-11-06  
**Status da interface:** Implementada e verificada com dados sintéticos isolados.

## Entregue

- `/emendas` apresenta lista, busca textual, filtros por exercício e situação, paginação e indicadores.
- `/emendas/new` apresenta o formulário de rascunho.
- `/emendas/:id` apresenta os dados disponíveis e o histórico de versões.
- `/emendas/:id/edit` apresenta edição somente quando a situação é exatamente `elaboration`.
- As quatro rotas permanecem dentro da aplicação autenticada e do `SafeLayout` existente.
- Escopo de organização e município é somente leitura, recebido pelo contrato de referências; a interface não permite escolher ou forjar esse contexto.
- Exercício, autoria, destinatário, moeda, escala decimal e rótulos de situação vêm exclusivamente do serviço de referências.
- Valores são validados como texto decimal exato, sem arredondamento ou limites legais presumidos.
- Indicadores ausentes aparecem como “—”; totais em moedas diferentes são apresentados separadamente.
- O histórico não oferece exclusão nem edição de versões.

## Limite operacional

As telas dependem de `DraftService`, mas o serviço padrão é intencionalmente bloqueado e não faz chamadas de rede. Nenhum endpoint ou adaptador autenticado foi criado: a autorização institucional confiável e o mapeamento de permissões da C1.1 não foram homologados. A interface autenticada, portanto, não carrega nem grava dados reais. Componentes de apresentação aceitam serviços injetados apenas para testes isolados.

Não foram alterados OIDC, autenticação, RBAC, banco, migrations, seeds ou configuração de Produção.
