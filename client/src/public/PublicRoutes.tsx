import React from 'react';
import { Switch, Route, useLocation } from 'wouter';
import { useCallback, useState } from 'react';
import PublicLayout from './PublicLayout';
import HomePage from './HomePage';
import VereadoresPage from './VereadoresPage';
import VereadorDetalhesModerno from './VereadorDetalhesModerno';
import DocumentosPage from './DocumentosPageBasic';
import AtividadesPage from './AtividadesPage';
import AtividadeDetailPage from './AtividadeDetailPage';
import EventDetailsPage from './EventDetailsPage';
import SessoesPage from './SessoesPage';
import NoticiasPage from './NoticiasPage';
import NoticiaDetalhePage from './NoticiaDetalhePage';
import ContatoPage from './ContatoPageFunctional';
import ComissoesPage from './ComissoesPageBasic';
import ComissaoDetalhePage from './ComissaoDetalhePage';
import MesaDiretoraPage from './MesaDiretoraPage';
import DocumentDetails from './DocumentDetails';
import PesquisaPage from './PesquisaPage';
import NotFound from '@/pages/not-found';
import OuvidoriaHome from './ouvidoria/OuvidoriaHome';
import Wizard from './ouvidoria/Wizard';
import Lookup from './ouvidoria/Lookup';
import ManifestationsPage from './ManifestationsPage';
import FormulariosPage from './FormulariosPage';
import FormularioPublicoPage from './FormularioPublicoPage';
import SiteMapPage from './SiteMapPage';
import { PublicContracts, PublicTenderDetail, PublicTenderList } from './procurement/ProcurementPublicPages';
import EmendasPublicasPage from './EmendasPublicasPage';
import EmendaPublicaDetalhePage from './EmendaPublicaDetalhePage';

export default function PublicRoutes() {
  const [, setLocation] = useLocation();
  const [lookupSeed, setLookupSeed] = useState<{ protocol: string; autoConsult?: boolean } | null>(null);
  const openLookup = useCallback((protocol: string, autoConsult = false) => {
    setLookupSeed({ protocol, autoConsult });
    setLocation('/ouvidoria/consultar');
  }, [setLocation]);
  const clearLookupSeed = useCallback(() => setLookupSeed(null), []);
  return (
    <PublicLayout>
      <Switch>
        <Route path="/ouvidoria">
          {() => <OuvidoriaHome onConsult={openLookup} />}
        </Route>
        <Route path="/ouvidoria/nova/OUVIDORIA">
          {() => <Wizard key="OUVIDORIA" domain="OUVIDORIA" onConsult={openLookup} />}
        </Route>
        <Route path="/ouvidoria/nova/ESIC">
          {() => <Wizard key="ESIC" domain="ESIC" onConsult={openLookup} />}
        </Route>
        <Route path="/ouvidoria/consultar">
          {() => <Lookup seed={lookupSeed} onSeedConsumed={clearLookupSeed} />}
        </Route>
        <Route path="/mapa-do-site" component={SiteMapPage} />
        <Route path="/public/mapa-do-site" component={SiteMapPage} />
        <Route path="/licitacoes/:id" component={PublicTenderDetail} />
        <Route path="/licitacoes" component={PublicTenderList} />
        <Route path="/emendas-publicas/:id" component={EmendaPublicaDetalhePage} />
        <Route path="/emendas-publicas" component={EmendasPublicasPage} />
        <Route path="/contratos" component={PublicContracts} />
        <Route path="/public" component={HomePage} />
        <Route path="/" component={HomePage} />
        
        <Route path="/public/vereadores" component={VereadoresPage} />
        <Route path="/vereadores" component={VereadoresPage} />
        
        <Route path="/public/vereadores/:slug" component={VereadorDetalhesModerno} />
        <Route path="/vereadores/:slug" component={VereadorDetalhesModerno} />
        
        <Route path="/public/documentos" component={DocumentosPage} />
        <Route path="/documentos" component={DocumentosPage} />
        
        <Route path="/public/documentos/:id" component={DocumentDetails} />
        <Route path="/documentos/:id" component={DocumentDetails} />
        
        <Route path="/public/atividades" component={AtividadesPage} />
        <Route path="/atividades" component={AtividadesPage} />
        
        <Route path="/public/atividades/:id" component={AtividadeDetailPage} />
        <Route path="/atividades/:id" component={AtividadeDetailPage} />
        
        <Route path="/comissoes" component={ComissoesPage} />
        <Route path="/public/comissoes" component={ComissoesPage} />
        
        <Route path="/comissoes/:id" component={ComissaoDetalhePage} />
        <Route path="/public/comissoes/:id" component={ComissaoDetalhePage} />
        
        <Route path="/public/eventos/:id" component={EventDetailsPage} />
        <Route path="/eventos/:id" component={EventDetailsPage} />
        
        <Route path="/public/sessoes" component={SessoesPage} />
        <Route path="/sessoes" component={SessoesPage} />
        
        <Route path="/public/noticias" component={NoticiasPage} />
        <Route path="/noticias" component={NoticiasPage} />
        
        <Route path="/public/noticias/:id" component={NoticiaDetalhePage} />
        <Route path="/noticias/:id" component={NoticiaDetalhePage} />
        
        <Route path="/public/contato" component={ContatoPage} />
        <Route path="/contato" component={ContatoPage} />

        <Route path="/manifestacoes" component={ManifestationsPage} />
        
        <Route path="/public/mesa-diretora" component={MesaDiretoraPage} />
        <Route path="/mesa-diretora" component={MesaDiretoraPage} />
        
        <Route path="/public/pesquisa" component={PesquisaPage} />
        <Route path="/pesquisa" component={PesquisaPage} />

        <Route path="/public/formularios" component={FormulariosPage} />
        <Route path="/public/formularios/:id" component={FormularioPublicoPage} />
        
        {/* Adicionar outras rotas públicas aqui */}
        <Route component={NotFound} />
      </Switch>
    </PublicLayout>
  );
}
