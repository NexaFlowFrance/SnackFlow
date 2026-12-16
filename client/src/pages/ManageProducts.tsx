import { CategoriesTab } from "@/components/menu/CategoriesTab";
import { ImportTab } from "@/components/menu/ImportTab";
import { OptionsTab } from "@/components/menu/OptionsTab";
import { ProductsTab } from "@/components/menu/ProductsTab";
import { Page } from "@/components/panel";
import { useHashTab } from "@/hooks/useHash";

const TABS = { produits: ProductsTab, categories: CategoriesTab, options: OptionsTab, import: ImportTab };

/** La carte du restaurant. Chaque onglet a son entrée dans le menu latéral. */
export default function ManageProducts() {
  const [tab] = useHashTab(Object.keys(TABS) as (keyof typeof TABS)[], "produits");
  const Tab = TABS[tab];
  return <Page><Tab /></Page>;
}
