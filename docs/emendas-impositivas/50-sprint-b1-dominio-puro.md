# 50 — Sprint B1: domínio puro

**Escopo:** fundação isolada de domínio para Emendas Impositivas.
**Status:** implementada em Development; sem integração com a inicialização do app.

## Estrutura entregue

```text
server/emendas/domain/
  errors.ts
  events/
  policies/
  schemas/
  types/
  validators/
server/emendas/tests/
```

## Modelos

Schemas estritos e tipos inferidos representam município, organização institucional, vínculo institucional, exercício, emenda e situação, autoria parlamentar, valor monetário, beneficiário, destinação, impedimento técnico, remanejamento, execução orçamentária, metadados documentais, auditoria e envelope de evento de integração.

Os objetos são dados: não carregam repositórios, autenticação, persistência, storage, publicação ou chamadas externas. Metadados documentais não incluem URL/caminho de armazenamento. Eventos e auditoria são contratos em memória, não filas ou trilhas persistidas.

## Validações implementadas

- Schemas Zod estritos com campos obrigatórios, formatos, identificadores e datas verificáveis.
- Coerência estrutural em memória entre município, organizações, autores, emenda, destinações e beneficiários; coerência do município de origem/destino de evento.
- Datas ISO com fuso explícito para instantes e data de calendário validada para vigência.
- Valor monetário representado por inteiro na menor unidade configurada. Conversão decimal usa texto e escala explícita, valida o limite por dígitos e rejeita notação exponencial e arredondamento; não calcula valores por ponto flutuante. Nenhuma moeda ou escala padrão é inferida.
- Versões positivas nos contratos; ordem crescente para versões de agregado, sem exigir sequência contígua.
- Transições recebem política explicitamente fornecida. Não existe grafo legal ou municipal padrão.
- Simulação pura de IDs de evento duplicados; não mantém estado entre chamadas.
- Erros de domínio tipados e sem efeitos colaterais.

## Limites intencionais

- Nenhuma percentagem, limite financeiro, prazo, transição legal ou regra local foi presumida.
- Os tipos de situação representam conceitos da especificação; não aplicam tramitação real.
- Nenhum endpoint, tela, rota, tabela, migration, seed, serviço de aplicação, repositório, autenticação, sessão, publicação ou adapter externo foi criado.
- Não há dados pessoais reais nos fixtures de teste.
- A estrutura não foi registrada no agregador de rotas, schema global ou inicialização do aplicativo.

## Verificação

`tsx --test server/emendas/tests/domain.test.ts`: 10 testes aprovados, sem acesso a banco, storage, OIDC ou rede. A verificação TypeScript não introduziu diagnósticos: a linha de base e a verificação atual apresentam os mesmos 362 diagnósticos preexistentes; o comando global ainda retorna código 2 por esses erros legados.
