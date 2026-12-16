import { Redirect } from "wouter";
import { useAuth } from "@/_core/hooks/useAuth";
import { Accounts } from "@/components/console/Accounts";
import { AllOrders } from "@/components/console/AllOrders";
import { Anomalies } from "@/components/console/Anomalies";
import { ConsoleOverview } from "@/components/console/ConsoleOverview";
import { Restaurants } from "@/components/console/Restaurants";
import { Page, PageLoader } from "@/components/panel";
import { useHashTab } from "@/hooks/useHash";

const TABS = { overview: ConsoleOverview, snacks: Restaurants, users: Accounts, orders: AllOrders, anomalies: Anomalies };

/** Console de l'administrateur, en mode multi-établissements. */
export default function SupportDashboard() {
  const { loading, isMasterAdmin } = useAuth({ redirectOnUnauthenticated: true, redirectPath: "/login" });
  const [tab] = useHashTab(Object.keys(TABS) as (keyof typeof TABS)[], "overview");
  if (loading) return <PageLoader />;
  if (!isMasterAdmin) return <Redirect to="/dashboard" />;
  const Tab = TABS[tab];
  return <Page><Tab /></Page>;
}
