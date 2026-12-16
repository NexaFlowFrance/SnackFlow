import { useState } from "react";
import { Download, ExternalLink, LayoutTemplate, Loader2, LogIn, MoreHorizontal, Pencil, Plus, Store, Trash2, WandSparkles } from "lucide-react";
import { Beef, Fish, Pizza, Sandwich, Wine } from "lucide-react";
import { toast } from "sonner";
import { Field, SwitchField } from "@/components/Field";
import { EmptyState, IconTile, PageHeader, PageLoader, PanelCard, Pill, tableBody, tableHead } from "@/components/panel";
import QuickSnackCreator from "@/components/QuickSnackCreator";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { downloadCsv } from "@/lib/csv";
import { plural } from "@/lib/format";
import { trpc, type RouterOutputs } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { contains, SearchBox } from "./SearchBox";

type Restaurant = RouterOutputs["support"]["getAllSnacks"][number];
type Open = { type: "create" | "wizard" } | { type: "edit" | "template"; restaurant: Restaurant };

const onError = (error: { message: string }) => {
  toast.error(error.message);
};

export function Restaurants() {
  const utils = trpc.useUtils();
  const { data: restaurants } = trpc.support.getAllSnacks.useQuery();
  const { data: users = [] } = trpc.support.getAllUsers.useQuery();
  const [search, setSearch] = useState("");
  const [dialog, setDialog] = useState<Open | null>(null);
  const close = () => setDialog(null);

  const remove = trpc.support.deleteSnack.useMutation({
    onSuccess: () => {
      utils.support.invalidate();
      toast.success("Restaurant supprimé");
    },
    onError,
  });
  const impersonate = trpc.support.impersonate.useMutation({
    onSuccess: () => {
      localStorage.setItem("snackflow_impersonate", "1");
      window.location.assign("/dashboard");
    },
    onError,
  });
  const openPanel = (restaurant: Restaurant) => {
    const owner = users.find(user => user.snackId === restaurant.id);
    if (!owner) return void toast.error("Aucun compte n'est rattaché à ce restaurant");
    if (window.confirm(`Ouvrir l'espace de ${restaurant.name} avec le compte de ${owner.name || owner.email} ?`)) impersonate.mutate({ userId: owner.id });
  };

  if (!restaurants) return <PageLoader />;
  const shown = restaurants.filter(r => contains(search, r.name, r.slug, r.email, r.ownerName));

  return (
    <>
      <PageHeader title="Restaurants" description={plural(restaurants.length, "établissement")}>
        <SearchBox value={search} onChange={setSearch} label="Chercher un restaurant" />
        <Button
          variant="outline"
          size="icon"
          aria-label="Exporter en CSV"
          title="Exporter en CSV"
          onClick={() => downloadCsv("restaurants", ["Nom", "Adresse web", "Email", "Téléphone", "Responsable", "Actif", "Paiement"], shown.map(r => [r.name, r.slug, r.email, r.phone, r.ownerName, r.isActive ? "Oui" : "Non", r.paymentProvider]))}
        >
          <Download />
        </Button>
        <Button variant="outline" onClick={() => setDialog({ type: "wizard" })}><WandSparkles /> Créer depuis une photo</Button>
        <Button onClick={() => setDialog({ type: "create" })}><Plus /> Nouveau restaurant</Button>
      </PageHeader>

      <PanelCard bodyClassName="p-0">
        {shown.length === 0 ? <EmptyState icon={Store} title="Aucun restaurant trouvé" /> : (
          <div className="overflow-x-auto rounded-xl">
            <table className="w-full whitespace-nowrap">
              <thead className={tableHead}><tr className="border-b"><th>Restaurant</th><th>Responsable</th><th>Contact</th><th>Commandes</th><th>Paiement</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody className={tableBody}>
                {shown.map(restaurant => (
                  <tr key={restaurant.id} className="hover:bg-slate-50">
                    <td>
                      <div className="flex items-center gap-3">
                        <IconTile icon={Store} className={restaurant.isActive ? "bg-red-50 text-primary" : "bg-secondary text-muted-foreground"} />
                        <div><p className="font-medium">{restaurant.name}</p><p className="text-xs text-muted-foreground">/{restaurant.slug}</p></div>
                      </div>
                    </td>
                    <td>{restaurant.ownerName ?? "Aucun"}</td>
                    <td className="text-muted-foreground">{restaurant.email || restaurant.phone || "Non renseigné"}</td>
                    <td><Pill className={restaurant.isActive ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : undefined}>{restaurant.isActive ? "Ouvertes" : "Suspendues"}</Pill></td>
                    <td className="text-muted-foreground">{restaurant.paymentProvider === "none" ? "Sur place" : <span className="capitalize">{restaurant.paymentProvider}</span>}</td>
                    <td className="text-right">
                      <Button variant="outline" size="sm" disabled={impersonate.isPending} onClick={() => openPanel(restaurant)}><LogIn /> Ouvrir</Button>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="ml-1" aria-label={`Autres actions sur ${restaurant.name}`}><MoreHorizontal /></Button></DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-56">
                          <DropdownMenuItem onClick={() => setDialog({ type: "edit", restaurant })}><Pencil /> Modifier</DropdownMenuItem>
                          <DropdownMenuItem onClick={() => setDialog({ type: "template", restaurant })}><LayoutTemplate /> Ajouter une carte type</DropdownMenuItem>
                          <DropdownMenuItem asChild><a href={`/${restaurant.slug}`} target="_blank" rel="noopener noreferrer"><ExternalLink /> Voir la page de commande</a></DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem variant="destructive" onClick={() => window.confirm(`Supprimer définitivement ${restaurant.name}, sa carte et ses commandes ?`) && remove.mutate({ snackId: restaurant.id })}><Trash2 /> Supprimer</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </PanelCard>

      {dialog?.type === "create" && <RestaurantDialog onClose={close} />}
      {dialog?.type === "edit" && <RestaurantDialog restaurant={dialog.restaurant} onClose={close} />}
      {dialog?.type === "template" && <TemplateDialog restaurant={dialog.restaurant} onClose={close} />}
      <QuickSnackCreator open={dialog?.type === "wizard"} onOpenChange={open => !open && close()} onSuccess={() => utils.support.invalidate()} />
    </>
  );
}

/** « Chez Léa & Fils » → « chez-lea-fils » */
const toSlug = (name: string) => name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function RestaurantDialog({ restaurant, onClose }: { restaurant?: Restaurant; onClose: () => void }) {
  const utils = trpc.useUtils();
  const [form, setForm] = useState({
    name: restaurant?.name ?? "",
    slug: restaurant?.slug ?? "",
    email: restaurant?.email ?? "",
    phone: restaurant?.phone ?? "",
    address: restaurant?.address ?? "",
    isActive: restaurant?.isActive ?? true,
  });
  const [slugEdited, setSlugEdited] = useState(!!restaurant);
  const set = (changes: Partial<typeof form>) => setForm(current => ({ ...current, ...changes }));
  const options = {
    onSuccess: () => {
      utils.support.invalidate();
      toast.success("Restaurant enregistré");
      onClose();
    },
    onError,
  };
  const create = trpc.support.createSnack.useMutation(options);
  const update = trpc.support.updateSnack.useMutation(options);
  const pending = create.isPending || update.isPending;

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const data = { name: form.name.trim(), slug: form.slug, email: form.email.trim() || null, phone: form.phone.trim() || null, address: form.address.trim() || null, isActive: form.isActive };
    if (restaurant) update.mutate({ snackId: restaurant.id, ...data });
    else create.mutate(data);
  };

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{restaurant ? `Modifier ${restaurant.name}` : "Nouveau restaurant"}</DialogTitle>
          {!restaurant && <DialogDescription>Créez ensuite un compte rattaché à ce restaurant : son responsable règlera lui-même ses horaires, ses emails et son paiement.</DialogDescription>}
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <Field id="restaurantName" label="Nom" className="sm:col-span-2">
            <Input id="restaurantName" required value={form.name} onChange={e => set({ name: e.target.value, ...(!slugEdited && { slug: toSlug(e.target.value) }) })} />
          </Field>
          <Field id="restaurantSlug" label="Adresse de la page de commande" hint={`${window.location.origin}/${form.slug}`} className="sm:col-span-2">
            <Input id="restaurantSlug" required minLength={2} value={form.slug} onChange={e => { setSlugEdited(true); set({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-") }); }} />
          </Field>
          <Field id="restaurantEmail" label="Email"><Input id="restaurantEmail" type="email" value={form.email} onChange={e => set({ email: e.target.value })} /></Field>
          <Field id="restaurantPhone" label="Téléphone"><Input id="restaurantPhone" type="tel" value={form.phone} onChange={e => set({ phone: e.target.value })} /></Field>
          <Field id="restaurantAddress" label="Adresse postale" className="sm:col-span-2"><Input id="restaurantAddress" value={form.address} onChange={e => set({ address: e.target.value })} /></Field>
          <SwitchField className="sm:col-span-2" label="Commandes ouvertes" checked={form.isActive} onChange={isActive => set({ isActive })} />
          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="outline" onClick={onClose}>Annuler</Button>
            <Button type="submit" disabled={pending}>{pending && <Loader2 className="animate-spin" />} Enregistrer</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const TEMPLATES = [
  { id: "burger", label: "Burgers", content: "Burgers, accompagnements, boissons", icon: Beef },
  { id: "pizzeria", label: "Pizzeria", content: "Pizzas, desserts, boissons", icon: Pizza },
  { id: "kebab", label: "Kebab", content: "Kebabs, garnitures, boissons", icon: Sandwich },
  { id: "sushi", label: "Sushi", content: "Makis, sushis, boissons", icon: Fish },
  { id: "brasserie", label: "Brasserie", content: "Entrées, plats, desserts, boissons", icon: Wine },
] as const;

function TemplateDialog({ restaurant, onClose }: { restaurant: Restaurant; onClose: () => void }) {
  const [selected, setSelected] = useState<(typeof TEMPLATES)[number]["id"]>("burger");
  const apply = trpc.support.applyMenuTemplate.useMutation({
    onSuccess: () => {
      toast.success("Carte ajoutée");
      onClose();
    },
    onError,
  });

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Ajouter une carte type</DialogTitle>
          <DialogDescription>Les catégories et les produits s'ajoutent à la carte actuelle de {restaurant.name}.</DialogDescription>
        </DialogHeader>
        <div role="radiogroup" aria-label="Carte type" className="space-y-2">
          {TEMPLATES.map(template => (
            <button
              key={template.id}
              type="button"
              role="radio"
              aria-checked={selected === template.id}
              onClick={() => setSelected(template.id)}
              className={cn("flex w-full items-center gap-3 rounded-lg border p-3 text-left transition-colors hover:bg-accent", selected === template.id && "border-primary bg-red-50 hover:bg-red-50")}
            >
              <IconTile icon={template.icon} className="bg-secondary" />
              <span><span className="block text-sm font-medium">{template.label}</span><span className="block text-[13px] text-muted-foreground">{template.content}</span></span>
            </button>
          ))}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Annuler</Button>
          <Button disabled={apply.isPending} onClick={() => apply.mutate({ snackId: restaurant.id, templateId: selected })}>{apply.isPending && <Loader2 className="animate-spin" />} Ajouter cette carte</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
