# 14 — Modelo de produto, instalação e organização

## Decisão de produto

Conforme decisão expressa do responsável, o repositório do portal legislativo de Urânia é uma instalação específica de cliente e **não deve ser presumido como base universal do HabitaLegis**. O HabitaLegis é a solução reutilizável. O domínio de Emendas deve poder operar em uma fronteira própria e integrar-se, no futuro, a Câmara e Prefeitura. Não há requisito de transformar imediatamente o portal legislativo existente em plataforma multi-tenant.

Esta decisão orienta o desenho, mas não autoriza integração, implementação, migração, deploy nem uso de dados reais.

## Conceitos e dimensões futuras

| Conceito | Significado | Identificador conceitual futuro | Regra |
|---|---|---|---|
| Produto | HabitaLegis, código, contratos e capacidades reutilizáveis. | `product_id`/versão do produto. | Não equivale a uma instalação ou ente público. |
| Instalação | Implantação técnica controlada para uma relação municipal específica. | `installation_id`. | Recomendação inicial: implantação isolada por município/par institucional; não compartilhar dados entre instalações. |
| Município | Ente federativo e contexto de regras orçamentárias locais. | Código oficial do Município, validado antes do uso. | Município não substitui organização institucional nem é identidade de usuário. |
| Organização | Câmara, Prefeitura ou órgão legalmente participante. | ID interno opaco, CNPJ/identificador oficial em cadastro restrito. | Cada membro possui papel e escopo explícitos na organização. |
| Usuário/membership | Pessoa e vínculo temporal com uma organização e função. | Identidade do provedor + membership interno. | Papel global isolado não concede permissão institucional. |
| Exercício/regra | Período financeiro e versão das regras aplicáveis. | Exercício + referência/versionamento de norma. | Cada decisão preserva a regra vigente na data e a fonte aprovada. |
| Conector | Integração contratual com portal legislativo, sistema contábil ou órgão oficial. | Sistema origem + versão de contrato. | Não transfere propriedade nem autorização sobre campos fora do contrato. |

São conceitos de domínio, não tabelas já existentes. O repositório não foi alterado para representá-los.

## Alternativas de implantação e compartilhamento

| Modelo | Reutilização | Isolamento | Custo/complexidade | Adequação |
|---|---|---|---|---|
| Instalação isolada por instituição, sem integração nativa | Baixo a médio; repetição de implantação. | Alto se banco, identidade e arquivos forem segregados. | Menor superfície, mas duplica operação e conciliação. | Não atende por si só ao ciclo Câmara–Prefeitura. |
| Serviço único multi-organização/multi-município | Alto. | Depende de isolamento rigoroso em cada endpoint, job, arquivo, exportação e papel. | Alta complexidade operacional, de suporte e de segurança. | Não é pressuposto nem etapa inicial necessária. |
| Serviço de Emendas separado, uma instalação isolada por par municipal, com duas organizações internas e contratos de API | Alto núcleo reutilizável; instalação independente por município. | Limite técnico de implantação entre municípios e autorização Câmara/Prefeitura dentro da instalação. | Moderado/alto; serviço, banco, storage, monitoramento e integração próprios. | **Recomendado para a primeira implantação**, sujeito a ADR e avaliação operacional. |

## Reutilizável versus específico

**Potencialmente reutilizável:** modelo de estados configurável; trilha de eventos; registro de origens; conexão versionada entre domínios; políticas de publicação; filtros e documentação de API.

**Específico de cada instalação/município:** normas, parâmetros por exercício, orçamento, organizações e unidades, identidades, responsabilidades, calendários, ERP contábil, regimento, documentos oficiais e regras de publicação.

Qualquer referência ao portal atual é integração opcional e contratada; não se importam tabelas, sessões, papéis ou conexões desse sistema por conveniência.

## Salvaguardas para avaliação futura

- Identificadores de organização, instalação e exercício não são recebidos do cliente como autorização confiável; o servidor deriva o escopo de uma identidade autenticada.
- Documentos/objetos, exportações, relatórios, filas e logs têm o mesmo limite de acesso das APIs.
- Não há compartilhamento entre municípios por padrão. Cooperação intermunicipal exigiria finalidade, base legal, contrato, design e aprovação próprios.
- A saída/encerramento de uma instituição preserva documentos e trilha conforme temporalidade aprovada; não exclui o histórico da outra.
- Escolha de hospedagem, RPO/RTO, transferência internacional/localidade e custo depende de revisão técnica e contratual futura.
