import { useEffect } from "react";
import { Switch, Route, useLocation } from "wouter";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import Dashboard from "@/pages/dashboard/Dashboard";
import SafeLayout from "@/components/layout/SafeLayout";
import LoginPage from "@/pages/login/LoginPage";
import EmailVerificationPage from "@/pages/login/EmailVerificationPage";
import UserList from "@/pages/users/UserList";
import UserForm from "@/pages/users/UserForm";
import LegislatureList from "@/pages/legislatures/LegislatureList";
import LegislatureForm from "@/pages/legislatures/LegislatureForm";
import EventList from "@/pages/events/EventList";
import EventForm from "@/pages/events/EventForm";
import EventDetails from "@/pages/events/EventDetails";
import ActivityList from "@/pages/legislative-activities/ActivityList";
import ActivityForm from "@/pages/legislative-activities/ActivityForm";
import ActivityDetails from "@/pages/legislative-activities/ActivityDetails";
import DocumentList from "@/pages/documents/DocumentList";
import DocumentForm from "@/pages/documents/DocumentForm";
import DocumentDetails from "@/pages/documents/DocumentDetails";
import BulkActivitiesPage from "@/pages/bulk-records/BulkActivitiesPage";
import BulkDocumentsPage from "@/pages/bulk-records/BulkDocumentsPage";
import CommitteeList from "@/pages/committees/CommitteeList";
import CommitteeForm from "@/pages/committees/CommitteeForm";
import CommitteeDetails from "@/pages/committees/CommitteeDetails";
import CouncilorList from "@/pages/councilors/CouncilorList";
import CouncilorDetails from "@/pages/councilors/CouncilorDetails";
import BoardsPage from "@/pages/boards/BoardsPage";
import CreateBoardPage from "@/pages/boards/CreateBoardPage";
import BoardEdit from "@/pages/boards/BoardEdit";
import BoardDetails from "@/pages/boards/BoardDetails";
import ImagesPage from "@/pages/admin/ImagesPage";
import NewsPage from "@/pages/admin/NewsPage";
import NewsAuthoringPage from "@/components/news/NewsAuthoringPage";
import UploadsAudit from "@/pages/admin/UploadsAudit";
import ObjectStorageTest from "@/pages/admin/ObjectStorageTest";
import FileMigration from "@/pages/admin/FileMigration";
import ObjectStorageHealth from "@/pages/admin/ObjectStorageHealth";
import SystemBackups from "@/pages/admin/SystemBackups";
import BackupManager from "@/components/backup/BackupManager";
import DocumentMigrationPage from "@/pages/admin/DocumentMigrationPage";
import OrphanedFilesPage from "@/pages/admin/OrphanedFilesPage";
import CloudMigrationPage from "@/pages/CloudMigrationPage";
import FormularioList from "@/pages/admin/FormularioList";
import FormularioCreate from "@/pages/admin/FormularioCreate";
import FormularioDetails from "@/pages/admin/FormularioDetails";
import ServiceRatings from "@/pages/admin/ServiceRatings";
import ActivityDocumentSettings from "@/pages/admin/ActivityDocumentSettings";
import OuvidoriaEsicAdmin from "@/pages/admin/OuvidoriaEsicAdmin";
import OuvidoriaEsicSettings from "@/pages/admin/OuvidoriaEsicSettings";
import SettingsHome from "@/pages/admin/SettingsHome";
import ProfileAccessSettings from "@/pages/admin/ProfileAccessSettings";
import SiteMenuSettings from "@/pages/admin/SiteMenuSettings";
import PublicRoutes from "@/public/PublicRoutes";
import { useAuth } from "@/hooks/useAuth";
import { NotificationProvider } from "@/context/NotificationContext";
import NotificationToast from "@/components/ui/notifications/NotificationToast";
import VLibras from "@/components/VLibras";
import ProcurementHub from "@/pages/procurement/ProcurementHub";
import TenderFormPage from "@/pages/procurement/TenderFormPage";
import TenderDetailPage from "@/pages/procurement/TenderDetailPage";
import EmendasHome from "@/pages/emendas/EmendasHome";
import EmendaDetailPage from "@/pages/emendas/registration/EmendaDetailPage";
import EmendaWizard from "@/pages/emendas/registration/EmendaWizard";
import EmendasCatalogSettingsPage from "@/pages/emendas/registration/EmendasCatalogSettingsPage";
import SessionManagement from "@/pages/events/SessionManagement";
import SessionPublicPanelPage from "@/pages/events/SessionPublicPanelPage";

function AuthenticatedApp() {
  return (
    <SafeLayout>
      <Switch>
        <Route path="/" component={Dashboard} />
        <Route path="/dashboard" component={Dashboard} />
        <Route path="/gestao-sessoes" component={SessionManagement} />
        <Route path="/gestao-sessoes/:section" component={SessionManagement} />
        <Route path="/emendas/new" component={EmendaWizard} />
        <Route path="/emendas/configuracoes" component={EmendasCatalogSettingsPage} />
        <Route path="/emendas/:id/edit" component={EmendaWizard} />
        <Route path="/emendas/:id" component={EmendaDetailPage} />
        <Route path="/emendas" component={() => <EmendasHome />} />
        <Route path="/procurement" component={ProcurementHub} />
        <Route path="/procurement/new" component={TenderFormPage} />
        <Route path="/procurement/:id/edit" component={TenderFormPage} />
        <Route path="/procurement/:id" component={TenderDetailPage} />
        <Route path="/users" component={UserList} />
        <Route path="/users/new" component={UserForm} />
        <Route path="/users/:id" component={UserForm} />
        <Route path="/legislatures" component={LegislatureList} />
        <Route path="/legislatures/new" component={LegislatureForm} />
        <Route path="/legislatures/:id" component={LegislatureForm} />
        <Route path="/events" component={EventList} />
        <Route path="/events/new" component={EventForm} />
        <Route path="/events/edit/:id" component={EventForm} />
        <Route path="/events/:id" component={EventDetails} />
        <Route path="/activities" component={ActivityList} />
        <Route path="/activities/new" component={ActivityForm} />
        <Route path="/activities/bulk" component={BulkActivitiesPage} />
        <Route path="/activities/:id/edit" component={ActivityForm} />
        <Route path="/activities/:id" component={ActivityDetails} />
        <Route path="/documents" component={DocumentList} />
        <Route path="/documents/new" component={DocumentForm} />
        <Route path="/documents/bulk" component={BulkDocumentsPage} />
        <Route path="/documents/:id/edit" component={DocumentForm} />
        <Route path="/documents/:id" component={DocumentDetails} />
        <Route path="/committees" component={CommitteeList} />
        <Route path="/committees/new" component={CommitteeForm} />
        <Route path="/committees/edit/:id" component={CommitteeForm} />
        <Route path="/committees/:id" component={CommitteeDetails} />
        <Route path="/councilors" component={CouncilorList} />
        <Route path="/councilors/:id" component={CouncilorDetails} />
        <Route path="/boards" component={BoardsPage} />
        <Route path="/boards/new" component={CreateBoardPage} />
        <Route path="/boards/:id/edit" component={BoardEdit} />
        <Route path="/boards/:id" component={BoardDetails} />
        <Route path="/images" component={ImagesPage} />
        <Route path="/formularios/novo" component={FormularioCreate} />
        <Route path="/formularios" component={FormularioList} />
        <Route path="/formularios/:id" component={FormularioDetails} />
        <Route path="/news/new" component={NewsAuthoringPage} />
        <Route path="/news/:id/edit" component={NewsAuthoringPage} />
        <Route path="/news" component={NewsPage} />
        <Route path="/uploads-audit" component={UploadsAudit} />
        <Route path="/object-storage-test" component={ObjectStorageTest} />
        <Route path="/file-migration" component={FileMigration} />
        <Route path="/object-storage-health" component={ObjectStorageHealth} />
        <Route path="/document-migration" component={DocumentMigrationPage} />
        <Route path="/orphaned-files" component={OrphanedFilesPage} />
        <Route path="/cloud-migration" component={CloudMigrationPage} />
        <Route path="/system-backups" component={SystemBackups} />
        <Route path="/backup" component={BackupManager} />
        <Route path="/service-ratings" component={ServiceRatings} />
        <Route path="/settings/activity-documents" component={ActivityDocumentSettings} />
        <Route path="/settings/profiles" component={ProfileAccessSettings} />
        <Route path="/settings/ouvidoria" component={OuvidoriaEsicSettings} />
        <Route path="/settings/menus" component={SiteMenuSettings} />
        <Route path="/settings" component={SettingsHome} />
        <Route path="/ouvidoria-esic" component={OuvidoriaEsicAdmin} />
        <Route component={NotFound} />
      </Switch>
    </SafeLayout>
  );
}

function UnauthenticatedApp() {
  return (
    <Switch>
      <Route path="/login" component={LoginPage} />
      <Route path="/verify-email" component={EmailVerificationPage} />
      <Route>
        {() => {
          window.location.href = "/login";
          return null;
        }}
      </Route>
    </Switch>
  );
}

function App() {
  const [location] = useLocation();

  useEffect(() => {
    if (window.location.hash) return;
    window.scrollTo(0, 0);
    document.querySelectorAll<HTMLElement>("[data-route-scroll-container]").forEach((container) => {
      container.scrollTop = 0;
      container.scrollLeft = 0;
    });
  }, [location]);
  
  // Verificar se estamos em rotas especiais
  const isVerifyEmailRoute = location === "/verify-email";
  const isLoginRoute = location === "/login";
  
  // Verificar se estamos em uma rota pública
  const isPublicRoute = (
                       location === "/gestao-sessoes/painel-publico" ||
                       location.startsWith("/public") ||
                       location === "/mapa-do-site" ||
                       location === "/ouvidoria" ||
                       location.startsWith("/ouvidoria/") ||
                       location === "/" ||
                       location.startsWith("/documentos") ||
                       location.startsWith("/vereadores") ||
                       location.startsWith("/atividades") ||
                       location.startsWith("/sessoes") ||
                       location.startsWith("/eventos") ||
                       location.startsWith("/comissoes") ||
                       location.startsWith("/noticias") ||
                       location.startsWith("/contato") ||
                       location.startsWith("/manifestacoes") ||
                        location === "/emendas-publicas" ||
                        location.startsWith("/emendas-publicas/") ||
                       location.startsWith("/mesa-diretora") ||
                       location.startsWith("/pesquisa") ||
                       location.startsWith("/licitacoes") ||
                       location.startsWith("/contratos")) &&
                       !location.startsWith("/login") &&
                       !location.startsWith("/verify-email");
  
  // Chamar useAuth apenas quando necessário para rotas privadas
  const authResult = useAuth(!isPublicRoute);
  
  // Definir valores de auth baseado na rota
  const { isLoading, isAuthenticated } = isPublicRoute 
    ? { isLoading: false, isAuthenticated: false } 
    : authResult;
  
  // Renderizar o app com base no estado de autenticação e rota
  const renderApp = () => {
    // Se estamos em uma rota pública, renderize o site público sem verificação de auth
    if (isPublicRoute) {
      if (location === "/gestao-sessoes/painel-publico") {
        return <SessionPublicPanelPage />;
      }
      return (
        <TooltipProvider>
          <PublicRoutes />
          <Toaster />
        </TooltipProvider>
      );
    }
    
    // Se estiver carregando a autenticação, mostre o loading
    if (isLoading) {
      return (
        <div className="h-screen flex items-center justify-center">
          <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full"></div>
        </div>
      );
    }
    
    // Se estiver autenticado, mostre o app autenticado
    if (isAuthenticated) {
      return <AuthenticatedApp />;
    }
    
    // Caso contrário, renderize o app não autenticado
    if (isVerifyEmailRoute || isLoginRoute) {
      return <UnauthenticatedApp />;
    } else {
      // Redirecionar para login se não estiver autenticado
      window.location.href = "/login";
      return null;
    }
  };
  
  return (
    <TooltipProvider>
      <Toaster />
      {renderApp()}
      <VLibras />
    </TooltipProvider>
  );
}

export default App;
