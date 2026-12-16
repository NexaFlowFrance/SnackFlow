import { useEffect, useRef } from "react";
import { SETTINGS, type SettingsTab } from "@/components/navigation";
import { Page, PageHeader, PageLoader } from "@/components/panel";
import { Broadcast } from "@/components/settings/Broadcast";
import { DeliverySettings } from "@/components/settings/DeliverySettings";
import { EmailSettings } from "@/components/settings/EmailSettings";
import { HoursSettings } from "@/components/settings/HoursSettings";
import { LegalSettings } from "@/components/settings/LegalSettings";
import { LoyaltySettings } from "@/components/settings/LoyaltySettings";
import { PaymentSettings } from "@/components/settings/PaymentSettings";
import { PromoCodesManager } from "@/components/settings/PromoCodesManager";
import { RestaurantSettings } from "@/components/settings/RestaurantSettings";
import { TeamSettings } from "@/components/settings/TeamSettings";
import type { Restaurant } from "@/components/settings/useSaveRestaurant";
import { ShareCard } from "@/components/ShareCard";
import { useHashTab } from "@/hooks/useHash";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";

const TABS = Object.keys(SETTINGS) as SettingsTab[];

function Content({ tab, restaurant }: { tab: SettingsTab; restaurant: Restaurant }) {
  switch (tab) {
    case "restaurant": return <RestaurantSettings restaurant={restaurant} />;
    case "horaires": return <HoursSettings />;
    case "paiement": return <PaymentSettings />;
    case "livraison": return <DeliverySettings restaurant={restaurant} />;
    case "fidelite": return <LoyaltySettings />;
    case "promos": return <PromoCodesManager />;
    case "emails": return (
      <div className="space-y-4">
        <EmailSettings restaurantName={restaurant.name} restaurantEmail={restaurant.email ?? ""} />
        <Broadcast />
      </div>
    );
    case "equipe": return <TeamSettings />;
    case "partage": return <ShareCard />;
    case "legal": return <LegalSettings restaurant={restaurant} />;
  }
}

export default function SnackSettings() {
  const [tab] = useHashTab(TABS, "restaurant");
  const { data: restaurant } = trpc.snacks.current.useQuery();
  const look = SETTINGS[tab];

  // Sur téléphone, la liste défile : l'onglet ouvert reste visible
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    const current = nav.current?.querySelector<HTMLElement>('[aria-current="page"]');
    if (nav.current && current) nav.current.scrollLeft = current.offsetLeft - nav.current.offsetLeft - 16;
  }, [tab]);

  return (
    <Page className="max-w-[1200px]">
      <PageHeader title={look.label} description={look.description} />
      <div className="grid items-start gap-4 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-6">
        <nav ref={nav} aria-label="Réglages" className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 scrollbar-hide sm:mx-0 sm:px-0 lg:sticky lg:top-20 lg:flex-col">
          {TABS.map(key => {
            const { icon: Icon, label } = SETTINGS[key];
            return (
              <a
                key={key}
                href={`#${key}`}
                aria-current={key === tab ? "page" : undefined}
                className={cn(
                  "flex shrink-0 items-center gap-2.5 rounded-lg border border-transparent px-3 py-2 text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground",
                  key === tab && "border-border bg-card text-foreground shadow-xs",
                )}
              >
                <Icon className={cn("size-4", key === tab && "text-primary")} />
                {label}
              </a>
            );
          })}
        </nav>
        {restaurant ? <Content tab={tab} restaurant={restaurant} /> : <PageLoader />}
      </div>
    </Page>
  );
}
