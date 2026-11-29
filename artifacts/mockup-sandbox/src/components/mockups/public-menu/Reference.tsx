import React, { useState } from "react";
import "./_group.css";
import { Archive, BarChart3, Building, Calendar, DollarSign, Edit3, ExternalLink, Eye, FileEdit, FileText, Folder, Gavel, HelpCircle, Lightbulb, Scale, ScrollText, Shield, Users } from "lucide-react";
import { ReferenceMenu } from "./_ReferenceMenu";

const activities = [
  {
    category: "Proposições e Documentos",
    items: [
      { name: "Indicações", description: "Sugestões dos vereadores ao poder executivo", href: "/atividades?tipo=Indicação", external: false, icon: Lightbulb },
      { name: "Requerimentos", description: "Solicitações de informações e providências", href: "/atividades?tipo=Requerimento", external: false, icon: FileText },
      { name: "Moção", description: "Manifestações do poder legislativo", href: "/atividades?tipo=Moção", external: false, icon: Scale },
      { name: "Pauta", description: "Ordem do dia das sessões legislativas", href: "/atividades?tipo=Pauta", external: false, icon: ScrollText },
      { name: "Documentos", description: "Documentos oficiais e atas", href: "/documentos", external: false, icon: Folder },
    ],
  },
  {
    category: "Projetos e Legislação",
    items: [
      { name: "Projeto de Lei", description: "Propostas de criação ou alteração de leis", href: "/atividades?tipo=Projeto%20de%20Lei", external: false, icon: Edit3 },
      { name: "Projeto de Resolução", description: "Regulamentações internas da câmara", href: "/atividades?tipo=Projeto%20de%20Resolução", external: false, icon: FileEdit },
      { name: "Projeto de Decreto Legislativo", description: "Atos do poder legislativo com força de lei", href: "/atividades?tipo=Projeto%20de%20Decreto%20Legislativo", external: false, icon: Gavel },
      { name: "Projeto de Decreto", description: "Decretos propostos pelo poder legislativo", href: "/atividades?tipo=Projeto%20de%20Decreto", external: false, icon: FileText },
      { name: "Sessões Legislativas", description: "Acompanhe as reuniões do legislativo", href: "/sessoes", external: false, icon: Calendar },
      { name: "Leis", description: "Consulta ao acervo de leis do município", href: "https://cespro.com.br/visualizarLegislacao.php?cdMunicipio=3031", external: true, icon: ExternalLink },
    ],
  },
  {
    category: "Exercícios Anteriores",
    items: [
      { name: "Transparência", description: "Portal da Transparência do legislativo", href: "https://cidadesmg.com.br/portaltransparencia/faces/user/portal.xhtml?Param=CamEspinosa", external: true, icon: Calendar },
    ],
  },
];

const transparency = [
  {
    category: "Informações Financeiras",
    items: [
      { name: "Licitações", description: "Processos licitatórios realizados pela câmara", href: "https://cmespinosa.cidadesmg.com.br/portaltransparencia/publica/licitacoesContratacoesECompras/licitacoes/licitacoes.xhtml", external: true, icon: FileText },
      { name: "Contratos", description: "Contratos firmados e vigentes", href: "https://cmespinosa.cidadesmg.com.br/portaltransparencia/publica/licitacoesContratacoesECompras/contratosEAtas/contratosEAtas.xhtml?tipoContrato=1", external: true, icon: Archive },
      { name: "Balancetes", description: "Relatórios financeiros e balancetes mensais", href: "https://cmespinosa.cidadesmg.com.br/portaltransparencia/publica/execucaoOrcamentaria/despesa/despesa.xhtml", external: true, icon: BarChart3 },
      { name: "Prestação de Contas", description: "Demonstrativos contábeis e financeiros", href: "https://cmespinosa.cidadesmg.com.br/portaltransparencia/publica/planejamentoEPrestacaoDeContas/prestacaoDeContas/prestacaoDeContas.xhtml;jsessionid=xgG-ssnEimzXvhm0wVk5vAWvBmszZLXsMK6aolqk.transp", external: true, icon: DollarSign },
      { name: "Controle Interno", description: "Documentos de auditoria e controle interno", href: "/documentos?tipo=Controle%20Interno", external: false, icon: Shield },
    ],
  },
  {
    category: "Estrutura e Recursos",
    items: [
      { name: "Radar da Transparência", description: "Avaliação da transparência municipal", href: "https://radardatransparencia.atricon.org.br/", external: true, icon: Eye },
      { name: "Estrutura Organizacional", description: "Organograma e estrutura da câmara", href: "https://cmespinosa.cidadesmg.com.br/portaltransparencia/publica/estruturaOrganizacional/estruturaOrganizacional.xhtml;jsessionid=xgG-ssnEimzXvhm0wVk5vAWvBmszZLXsMK6aolqk.transp", external: true, icon: Building },
      { name: "Recursos Humanos", description: "Informações sobre servidores e folha", href: "https://cmespinosa.cidadesmg.com.br/portaltransparencia/publica/recursosHumanos/recursosHumanos.xhtml;jsessionid=xgG-ssnEimzXvhm0wVk5vAWvBmszZLXsMK6aolqk.transp", external: true, icon: Users },
      { name: "Perguntas e Respostas", description: "Esclarecimentos sobre transparência", href: "https://cmespinosa.cidadesmg.com.br/portaltransparencia/publica/perguntasERespostas/perguntasERespostas.xhtml;jsessionid=xgG-ssnEimzXvhm0wVk5vAWvBmszZLXsMK6aolqk.transp", external: true, icon: HelpCircle },
    ],
  },
];

export function Reference() {
  const [menu, setMenu] = useState<"activities" | "transparency">("activities");
  const [selectedCategory, setSelectedCategory] = useState(0);
  const categories = menu === "activities" ? activities : transparency;
  const switchMenu = (next: "activities" | "transparency") => {
    setMenu(next);
    setSelectedCategory(0);
  };
  return (
    <main className="reference-page">
      <div className="reference-page__switcher" role="group" aria-label="Escolher submenu">
        <button type="button" aria-pressed={menu === "activities"} onClick={() => switchMenu("activities")}>Atividades Legislativas</button>
        <button type="button" aria-pressed={menu === "transparency"} onClick={() => switchMenu("transparency")}>Transparência</button>
      </div>
      <ReferenceMenu
        onNavigate={() => {}}
        title={menu === "activities" ? "Atividades Legislativas" : "Transparência"}
        categories={categories}
        selectedCategory={selectedCategory}
        onSelectCategory={setSelectedCategory}
      />
    </main>
  );
}