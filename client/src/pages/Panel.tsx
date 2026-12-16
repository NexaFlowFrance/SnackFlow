import { lazy, Suspense, useEffect } from "react";
import { Route, Switch, useLocation } from "wouter";
import { useAuth } from "@/_core/hooks/useAuth";
import DashboardLayout from "@/components/DashboardLayout";
import { PageLoader } from "@/components/panel";

const Dashboard = lazy(() => import("./Dashboard"));
const Orders = lazy(() => import("./Orders"));
const OrderDetail = lazy(() => import("./OrderDetail"));
const ManageProducts = lazy(() => import("./ManageProducts"));
const Customers = lazy(() => import("./Customers"));
const Statistics = lazy(() => import("./Statistics"));
const SnackSettings = lazy(() => import("./SnackSettings"));
const MyAccount = lazy(() => import("./MyAccount"));
const SupportDashboard = lazy(() => import("./SupportDashboard"));

/** Toutes les pages de l'espace restaurateur partagent le même cadre, qui reste en place d'une page à l'autre. */
export default function Panel() {
  return (
    <DashboardLayout>
      <Suspense fallback={<PageLoader />}>
        <PanelRoutes />
      </Suspense>
    </DashboardLayout>
  );
}

function PanelRoutes() {
  const { isMasterAdmin } = useAuth();
  const [location, navigate] = useLocation();

  // L'administrateur d'une installation multi-établissements n'a pas de restaurant à lui
  const wrongSpace = isMasterAdmin ? location !== "/support-dashboard" && location !== "/my-account" : location === "/support-dashboard";
  useEffect(() => {
    if (wrongSpace) navigate(isMasterAdmin ? "/support-dashboard" : "/dashboard", { replace: true });
  }, [wrongSpace, isMasterAdmin, navigate]);
  if (wrongSpace) return <PageLoader />;

  return (
    <Switch>
      <Route path="/dashboard" component={Dashboard} />
      <Route path="/orders" component={Orders} />
      <Route path="/order-detail/:id" component={OrderDetail} />
      <Route path="/manage" component={ManageProducts} />
      <Route path="/customers" component={Customers} />
      <Route path="/statistics" component={Statistics} />
      <Route path="/settings" component={SnackSettings} />
      <Route path="/my-account" component={MyAccount} />
      <Route path="/support-dashboard" component={SupportDashboard} />
    </Switch>
  );
}
