# 15 — ADR: arquitetura e integração Câmara–Prefeitura

**Status:** recomendação documental; não implementada.
**Decisão proposta:** alternativa C — domínio de Emendas como serviço separado, reutilizável, implantado inicialmente em fronteira isolada por município/par institucional e integrado por contratos de eventos/API.
**Decisor:** responsável pelo produto, com aprovação posterior da Câmara, Prefeitura, segurança e jurídico.

## Contexto

O repositório de Urânia é uma instalação específica da Câmara e não comprova isolamento multi-institucional no código. O responsável esclareceu que ele não precisa tornar-se a plataforma universal do HabitaLegis nem ser convertido imediatamente em multi-tenant. O produto, entretanto, precisa suportar uma relação futura em que Legislativo e Executivo tenham responsabilidades distintas sobre o mesmo ciclo de emenda.

O sistema contábil do Executivo permanece fonte oficial dos fatos de execução financeira. O serviço não substitui ERP, protocolo, processo legislativo, Diário Oficial ou transmissão Audesp.

## Alternativas

- **A — módulos locais e APIs:** cada instituição mantém seu sistema/banco, com um módulo local ou componentes correspondentes e troca autenticada de eventos. Vantagens: dados permanecem perto do dono e falha de conectividade não necessariamente impede toda operação local. Custos: duplicação de código/versão, reconciliação distribuída, maior acoplamento a legados e dificuldade de histórico ponta a ponta.
- **B — serviço centralizado compartilhado:** um serviço central atende múltiplos municípios e instituições. Vantagens: evolução e visão comum centralizadas. Custos: maior concentração de dados e impacto de falha, exigência mais alta de multi-tenancy, IAM, segregação, operação e governança; não é necessário para uma implantação inicial.
- **C — arquitetura híbrida:** portal legislativo permanece independente; domínio de Emendas roda como serviço separado. A primeira implantação é dedicada ao par Câmara–Prefeitura de um município, com organizações distintas e políticas por recurso; troca de eventos ocorre por contrato versionado e autenticação mútua. Produto é reutilizável por instalação, sem banco compartilhado de municípios. Vantagens: reduz regressão no portal e mantém fronteira operacional; custo e dependência de API/rede precisam de operação própria.

## Comparação qualitativa

Escala: **Alta** = atributo mais favorável/forte; **Média** = depende de desenho ou operação; **Baixa** = desfavorável para início. Em “complexidade” e “risco de regressão”, menor é melhor. Não são medições de benchmark ou custo contratado.

| Dimensão | A — módulos locais | B — central multi-tenant | C — serviço híbrido dedicado |
|---|---|---|---|
| Segurança | Média: fronteiras distintas, múltiplas superfícies de integração. | Média: controles amplos de isolamento e impacto concentrado. | Alta se IAM, rede, dados e arquivos forem segregados e auditados. |
| Isolamento institucional | Média/alta, com replicação e APIs por instituição. | Depende criticamente de tenant-aware enforcement global. | Alta por instalação municipal dedicada e escopos separados dentro dela. |
| Complexidade operacional | Alta. | Alta. | Média/alta. |
| Custo inicial | Médio/alto por duplicação. | Alto para plataforma central segura. | Médio/alto, com serviço e operação próprios. |
| Facilidade de implantação | Baixa/média em legados heterogêneos. | Baixa no primeiro cliente. | Média, sem reforma do portal legado. |
| Escalabilidade | Média; replica módulo e integrações. | Alta em princípio, com custo de isolamento. | Alta por novas instalações, horizontaliza a camada de serviço se necessário. |
| Reutilização comercial | Média; forks/versões podem divergir. | Alta, mas exige operar produto multi-tenant. | Alta por núcleo comum e implantação/configuração por cliente. |
| Disponibilidade | Média; operações locais resilientes, integração pode atrasar. | Alta potencial, maior raio de impacto. | Média/alta; serviço separado pode falhar sem derrubar o portal, mas integração depende de rede. |
| Auditoria | Distribuída, reconciliação mais difícil. | Centralizada; controlar privilégios e retenção é essencial. | Ponta a ponta no domínio e referências de origem nos conectores. |
| Consistência | Eventual entre cópias locais. | Pode ser forte dentro do serviço, sujeito a integrações. | Consistência transacional no domínio; eventual entre sistemas externos, conciliada por eventos. |
| Dependência de conectividade | Média. | Alta para ambos os Poderes. | Alta para sincronização, mitigada com fila/outbox e recibo oficial. |
| Integração com legado | Alta adaptação repetida. | Pode exigir replatform/SSO mais amplo. | Conector isolado e explícito; legado permanece inalterado. |
| Risco de regressão no portal atual | Médio/alto. | Alto se instalado nele ou acoplado. | Baixo: não incorporar módulo ao portal sem autorização separada. |
| Manutenção | Versões em múltiplas instituições. | Uma plataforma, governança e operação mais exigentes. | Um núcleo e instalações versionadas; operação por instalação. |

## Decisão e consequências

Recomenda-se **C** para desenhar o produto, pois corresponde à decisão do responsável e evita transformar o portal da Câmara em plataforma universal. Um serviço por instalação municipal pode ter a Câmara e Prefeitura como organizações com escopos distintos. Compartilhamento de dado é permitido somente pelo contrato e pelas regras aprovadas. Outra prefeitura não tem conta, endpoint ou armazenamento no mesmo limite lógico por padrão.

Custos aceitos: infraestrutura, identidade, backup, observabilidade, suporte e versionamento próprios; integração por rede pode atrasar a atualização; duplicação de deploys requer releases compatíveis. Benefícios não comprovados: nenhum SLO, economia ou aderência de ERP é afirmado.

## Condições e pontos ainda não decididos

Antes de executar: sponsor autoriza um repositório/ambiente do serviço; duas instituições designam owners e controladores/operadores de dados; IAM e autenticação entre instituições são escolhidos; arquitetura de banco, storage, backups, rede e suporte recebe threat model/revisão; contrato é homologado. A escolha de linguagem/stack não transfere dados nem exige adotar dependências no portal.

Não usar o Neon/Cloudflare já conectado ao projeto como autorização para criar infraestrutura do serviço. Não foram feitas chamadas de escrita nem configuração externa nesta sprint.

## Reversão/alternativas futuras

O serviço pode ser desativado sem reverter alterações no portal (que não deve ser alterado por este ADR). Mensagens já aceitas preservam seu identificador e recibos; retries idempotentes não duplicam eventos. Migração para serviço central multi-tenant requer decisão e análise de risco separadas; não é uma evolução automática deste ADR.
