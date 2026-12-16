import { lazy, Suspense } from "react";
import { Loader2 } from "lucide-react";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { Toaster } from "./components/ui/sonner";
import { TooltipProvider } from "./components/ui/tooltip";
import HomeRouter from "./pages/HomeRouter";
import OrderPage from "./pages/OrderPage";

// La page de commande (vue par tous les clients) est chargée tout de suite.
// Le reste, dont tout l'espace restaurateur, n'est téléchargé qu'à la demande.
const TrackOrder = lazy(() => import("./pages/TrackOrder"));
const PaymentReturn = lazy(() => import("./pages/PaymentReturn"));
const LoyaltyPage = lazy(() => import("./pages/LoyaltyPage"));
const MesDonnees = lazy(() => import("./pages/MesDonnees"));
const Unsubscribe = lazy(() => import("./pages/Unsubscribe"));
const OrderRedirect = lazy(() => import("./pages/OrderRedirect"));
const NotFound = lazy(() => import("./pages/NotFound"));
const StandaloneSetup = lazy(() => import("./pages/StandaloneSetup"));
const Login = lazy(() => import("./pages/Login"));
const Panel = lazy(() => import("./pages/Panel"));

// Une seule route : le menu reste affiché quand on change de page
const PANEL_PATHS = /^\/(?:(?:dashboard|orders|manage|customers|statistics|settings|my-account|support-dashboard)|order-detail\/[^/]+)\/?$/;

function PageLoader() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
    </div>
  );
}

function Router() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Switch>
        {/* Pages publiques */}
        <Route path="/" component={HomeRouter} />
        <Route path="/track" component={TrackOrder} />
        <Route path="/track/:orderNumber" component={TrackOrder} />
        <Route path="/paiement/retour" component={PaymentReturn} />
        <Route path="/fidelite" component={LoyaltyPage} />
        <Route path="/mes-donnees" component={MesDonnees} />
        <Route path="/unsubscribe" component={Unsubscribe} />
        <Route path="/order" component={OrderRedirect} />
        <Route path="/order/:slug" component={OrderRedirect} />

        {/* Première configuration et connexion */}
        <Route path="/setup-standalone" component={StandaloneSetup} />
        <Route path="/login" component={Login} />

        {/* Espace restaurateur et console d'administration : un seul cadre pour toutes les pages */}
        <Route path={PANEL_PATHS} component={Panel} />

        {/* Page de commande d'un restaurant : /identifiant (à garder en dernier) */}
        <Route path="/404" component={NotFound} />
        <Route path="/:slug" component={OrderPage} />
        <Route component={NotFound} />
      </Switch>
    </Suspense>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <TooltipProvider>
        <Toaster />
        <Router />
      </TooltipProvider>
    </ErrorBoundary>
  );
}
