# 08 — Transparência pública

## Princípios

- Publicar por padrão a informação pública de interesse coletivo, com transparência ativa e atualização verificável.
- Separar **registro de origem**, **estado operacional**, **classificação jurídica** e **projeção pública**. Não compor o endpoint público lendo tabelas privadas diretamente.
- Não expor CPF integral, dados bancários, credenciais, assinatura sensível, endereço pessoal, dados pessoais excessivos ou documento restrito. A restrição precisa de fundamento, responsável e revisão; não é um mecanismo para esconder a execução.
- Cada valor publicado informa ente/titular, exercício, fonte, estado contábil, data de referência e método; totais não somam fases financeiras como se fossem valores distintos.
- A página pública responde claramente “nenhum registro localizado” e informa o último ciclo de atualização; ausência de dados e falha de ingestão são estados diferentes.
- Endpoints de leitura pública são anônimos, rate-limited, paginados, versionados e filtram no servidor. Respostas incluem apenas campos permitidos.

## Consulta e navegação

Filtros combináveis:

1. Município/tenant público e instituição responsável.
2. Exercício fiscal.
3. Origem: orçamento municipal, recurso estadual, transferência federal ou outra modalidade identificada.
4. Modalidade, instrumento e status público.
5. Parlamentar/autor, beneficiário, unidade/secretaria e área pública.
6. Faixa de valor autorizado/comprometido/liquidado/pago.
7. Situação financeira e execução física, sem inferir percentual quando a unidade não permite comparação.

Resultados têm ordenação estável, páginas ≤100 itens, títulos acessíveis, URLs estáveis e metadados de atualização. Exportação respeita filtros e a mesma classificação da tela.

## Página da emenda

| Bloco | Dados e regra de publicação |
|---|---|
| Identificação | Código público, exercício, esfera/modalidade, ente, data, origem, fundamento e estado público. |
| Autoria | Parlamentar(es)/mandato e ato aprovador que permitam rastrear a decisão, sem expor o operador do sistema como autor. |
| Objeto e destino | Descrição, finalidade, local, área, unidade executora, beneficiário legal e destino final publicável. |
| Orçamento e execução | Dotação, fonte/código, valor autorizado, empenhado, liquidado, pago, saldo/devolução, com data de corte e glossário de etapas. |
| Linha do tempo | Protocolos, pareceres publicados, atos, encaminhamentos, comunicação de impedimento e decisão, alterações/remanejamentos e prestação de contas. Cada etapa mostra data, ator institucional, fonte e documento liberado. |
| Execução física | Meta/unidade, valor planejado, quantidade entregue e aceite, resultado e evidência publicável. Status sem atualização é explicitado. |
| Documentos | Tipo, data, título, versão e responsável; arquivo previamente analisado/redigido. Links seguem tenant/classificação, expiração e logging. |
| Atualização e correção | Timestamp, origem dos dados, sincronização, versão, histórico de retificações e contato/canal LAI. |

## Indicadores e regras de cálculo

- Totais agregados distinguem autorização orçamentária, empenho, liquidação e pagamento. Pagamento não é somado a empenho para compor total “executado”.
- Valor de dotação e saldo do razão oficial são informados por exercício e código de aplicação; agregações entre fontes distintas não presumem fungibilidade.
- Gráfico/indicador tem numerador, denominador, unidade e corte temporal descritos; não exibir porcentagem sem base.
- Indicadores físicos referenciam metas aprovadas e unidade de medida; o percentual vem de regra validada (ex.: ponderação de metas) e não de média arbitrária.
- Nenhum relatório identifica pessoa física além do que for necessário e legalmente publicável. A equipe jurídica revisa cada classe de documento.

## API/exportação

Proposta futura, não existente nesta inspeção:

- `GET /api/public/v1/amendments` (lista paginada/filtros allowlisted), `GET /api/public/v1/amendments/{publicId}`, `GET /api/public/v1/exercises/{year}/summary`.
- Retorno `data`, `pagination`, `asOf`, `sourceStatus`, `schemaVersion`; valores decimais transmitidos como decimal/string com currency/unit.
- OpenAPI/JSON Schema publicados, cache publicável com ETag, CORS restrito ao domínio adequado, limites de requisição e proteções de export.
- CSV neutraliza células que iniciem `=`, `+`, `-`, `@`, tab ou carriage-return; exportação tem mesma versão pública.
- JSON e PDF são exportações de informação já publicável, com escopo, paginação/limite, trilha, expiração e não contêm anexos privados.

## Classificação da informação

| Classe | Exemplos | Acesso e publicação |
|---|---|---|
| Pública | Atos, número/código da emenda, descrição aprovada, autor, exercício, valores/etapas exigíveis, unidade e documentos liberados. | Acesso aberto, inclusive API, após validação/filtro e data de atualização. |
| Pública com tratamento | Beneficiário pessoa natural, endereço/localização, lista de atendidos, documento de identificação em ato publicado. | Publica somente campos mínimos/versão redigida; fundamento/autor da decisão documentados. |
| Restrita | Credencial, token, conta, CPF integral, sessão, parecer/rascunho interno, denúncia, contato pessoal, documentos com dado não público. | RBAC institucional, princípio da necessidade, trilha de acesso e retenção. |
| Sigilosa com fundamento legal | Exceção aplicada a documento/dado específico, identificada por dispositivo e prazo/revisão. | Negar acesso até expiração/revisão; registrar autoridade e possibilidade de recurso/LAI. “Sigilosa” não é rótulo genérico para o processo inteiro. |

Cada campo/documento tem proprietário, fonte (registro/ato/importação), finalidade, classificação, fundamento, classe de publicação, redaction, data de atualização, prazo de retenção e aprovador. Alterações geram versões. A publicação não replica todo o arquivo original se uma versão tratada pode cumprir a transparência.

## Testes de aceite

- Testar leitura anônima de dados elegíveis e negação de dados restritos/tenant alheio.
- Testar pesquisa, ordenação, paginação e exportação com conjuntos sintéticos; reconciliar total publicado com fonte contábil.
- Testar atraso/indisponibilidade de fonte e ausência real de emendas como mensagens distintas.
- Testar revisão pública de documentos, redactions, cache invalidation, URL expirada e histórico de retificação.
- Validar com LAI/LGPD/jurídico, controle interno e responsável pela transparência.
