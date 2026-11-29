# 64 — Sprint B3-A: identidade institucional e autorização

## Escopo e fronteiras

Esta sprint entrega contratos de identidade já autenticada, município, organização, vínculo, papel funcional, política explícita, recurso, ação e decisão de autorização. A identidade representa uma afirmação confiável fornecida por uma camada de autenticação existente; este módulo não autentica, não lê sessões e não implementa OIDC.

O contexto institucional deve ser escolhido explicitamente em cada operação. A política valida a correspondência do usuário, do vínculo ativo, da organização e do município, além do escopo do recurso. Vínculos adicionais não concedem acesso ao contexto selecionado nem são combinados implicitamente.

## Negação por padrão

Uma política é somente um mapa configurado de papel para regras de ação e tipo de recurso. Não há matriz de grants instalada como padrão. Ausência de política/regra resulta em `PERMISSION_NOT_CONFIGURED`; escopo inválido, vínculo indisponível, organização incorreta, estado incompatível ou contexto ausente resulta em negação codificada. Restrições de estado e tipo Câmara/Prefeitura são aplicadas somente quando declaradas na regra aprovada.

Os perfis conceituais são nomes para futura configuração: administrador institucional, gestor legislativo, parlamentar, equipe técnica legislativa, gestor executivo, equipe técnica executiva, controle interno, consulta institucional e consulta pública. Não atribuem privilégios e não concedem acesso a contas existentes. Administradores globais do HabitaLegis não recebem acesso implícito.

## Decisão e rastreabilidade

A avaliação pura devolve usuário, município, organização, ação, tipo/ID de recurso, resultado, motivo codificado, timestamp fornecido pelo chamador e identificador de correlação. O resultado é apenas um contrato em memória: nenhum evento é persistido. Não inclui token, cookie, sessão ou credenciais. O chamador deve obter o correlationId e timestamp de contexto confiável, persistir a trilha futuramente por fluxo aprovado e ignorar os identificadores institucionais não verificados que venham do cliente.

## Exclusões

Sem banco, migrations, autenticação, sessão, callback OIDC, rota HTTP, endpoint, tela, alteração de módulos existentes ou deploy. Não integrar a política às rotas existentes. B3-B não foi iniciada.
