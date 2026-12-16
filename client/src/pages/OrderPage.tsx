import { useEffect, useMemo, useState } from "react";
import { ArrowUp, CheckCircle, ClipboardList, Clock, Loader2, Package, Plus, Scale, ShoppingCart, Star } from "lucide-react";
import { toast } from "sonner";
import { useLocation } from "wouter";
import PWAInstallPrompt from "@/components/PWAInstallPrompt";
import { CustomizeDialog } from "@/components/order/CustomizeDialog";
import { OrderPanel, type OrderForm, type Totals } from "@/components/order/OrderPanel";
import { addToCart, cartCount, cartTotal, type CartItem, type MenuProduct } from "@/components/order/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useDynamicPWA } from "@/hooks/useDynamicPWA";
import { euro, haversineKm, hourMinute } from "@/lib/format";
import { trpc } from "@/lib/trpc";

const EMPTY_FORM: OrderForm = {
  customerName: "",
  customerPhone: "",
  customerEmail: "",
  orderType: "pickup",
  deliveryAddress: "",
  pickupTime: "",
  notes: "",
  promoCode: "",
  rewardId: null,
  payOnline: true,
};

const isEmail = (value: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value.trim());

/** Page de commande d'un restaurant : menu, panier, formulaire, paiement. */
export default function OrderPage({ params }: { params?: { slug?: string } }) {
  const [, navigate] = useLocation();
  const utils = trpc.useUtils();

  const [cart, setCart] = useState<CartItem[]>([]);
  const [form, setForm] = useState<OrderForm>(EMPTY_FORM);
  const [customizing, setCustomizing] = useState<MenuProduct | null>(null);
  const [activeCategoryId, setActiveCategoryId] = useState<number | null>(null);
  const [showCart, setShowCart] = useState(false);
  const [legal, setLegal] = useState<"mentions" | "cgu" | null>(null);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [placedOrder, setPlacedOrder] = useState<{ orderNumber: string; pickupTime: string; delivery: boolean } | null>(null);
  const [promo, setPromo] = useState<{ status: "idle" | "checking" | "valid" | "invalid"; discount: number; message?: string }>({ status: "idle", discount: 0 });
  const [delivery, setDelivery] = useState<{ checking: boolean; distanceKm: number | null; outOfZone: boolean; lat: number | null; lng: number | null }>({
    checking: false, distanceKm: null, outOfZone: false, lat: null, lng: null,
  });
  // Les créneaux dépendent de l'heure : on la rafraîchit chaque minute
  const [now, setNow] = useState(() => new Date());
  const today = useMemo(() => new Date(now.getFullYear(), now.getMonth(), now.getDate()), [now.getFullYear(), now.getMonth(), now.getDate()]); // eslint-disable-line react-hooks/exhaustive-deps

  // ----------------------------------------------------------------- Données
  const { data: systemInfo } = trpc.system.info.useQuery(undefined, { staleTime: Infinity });
  const isStandalone = systemInfo?.isStandaloneMode;
  const { data: standaloneSnacks } = trpc.snacks.list.useQuery(undefined, {
    enabled: isStandalone === true && !params?.slug,
    staleTime: 60_000,
  });
  const slug = params?.slug || (isStandalone && standaloneSnacks?.[0]?.slug) || "";
  const enabled = { enabled: !!slug };

  const { data: snack, isLoading: snackLoading } = trpc.snacks.getBySlug.useQuery({ slug }, { ...enabled, retry: false });
  const { data: products = [], isLoading: productsLoading } = trpc.products.listBySnack.useQuery({ snackSlug: slug }, enabled);
  const { data: categories = [] } = trpc.categories.listBySnack.useQuery({ snackSlug: slug }, enabled);
  const { data: supplements = [] } = trpc.supplements.available.useQuery({ slug }, enabled);
  const { data: supplementLinks = [] } = trpc.supplements.links.useQuery({ slug }, enabled);
  const { data: variants = [] } = trpc.variants.listBySnack.useQuery({ snackSlug: slug }, enabled);
  const { data: allSlots = [] } = trpc.orders.getAvailableSlots.useQuery(
    { snackSlug: slug, date: today },
    { enabled: !!snack, refetchInterval: 60_000 },
  );
  const emailForLoyalty = isEmail(form.customerEmail) ? form.customerEmail.trim().toLowerCase() : "";
  const { data: loyalty } = trpc.loyalty.getCustomerBalance.useQuery(
    { snackId: snack?.id ?? 0, email: emailForLoyalty },
    { enabled: !!snack?.id && !!emailForLoyalty, retry: false, staleTime: 30_000 },
  );

  useDynamicPWA({ name: snack?.name, slug: slug || undefined, logoUrl: snack?.logoUrl, themeColor: snack?.themeColor, description: snack?.description });

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    const onScroll = () => {
      setShowScrollTop(window.scrollY > 400);
      // De retour en haut de page, plus aucune catégorie n'est mise en avant
      if (window.scrollY < 80) {
        setActiveCategoryId(null);
        document.querySelector("[data-category-chip]")?.parentElement?.scrollTo({ left: 0 });
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      clearInterval(timer);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  // --------------------------------------------------------------- Dérivées
  const themeColor = snack?.themeColor && /^#[0-9a-fA-F]{6}$/.test(snack.themeColor) ? snack.themeColor : "#fb575d";

  const productsByCategory = useMemo(
    () => categories.map(category => ({ category, items: products.filter(p => p.categoryId === category.id) })).filter(group => group.items.length > 0),
    [categories, products],
  );
  const dailySpecials = useMemo(() => products.filter(p => p.isDailySpecial), [products]);

  const supplementsFor = (productId: number) => {
    const ids = new Set(supplementLinks.filter(link => link.productId === productId).map(link => link.supplementId));
    return supplements.filter(s => ids.has(s.id));
  };
  const variantsFor = (productId: number) => variants.filter(v => v.productId === productId);

  // Créneaux réservables : pas complets, et au moins 15 min + délai de préparation dans le futur
  const slots = useMemo(() => {
    const earliest = now.getTime() + (15 + (snack?.prepDelayMinutes ?? 0)) * 60_000;
    return allSlots.filter(slot => !slot.isFull && new Date(slot.time).getTime() >= earliest);
  }, [allSlots, now, snack?.prepDelayMinutes]);

  const itemsTotal = cartTotal(cart);
  const promoDiscount = promo.status === "valid" ? Math.min(promo.discount, itemsTotal) : 0;
  const rewardDiscount = useMemo(() => {
    const reward = loyalty?.rewards.find(r => r.id === form.rewardId);
    if (!reward || !loyalty?.customer || loyalty.customer.points < reward.pointsCost) return 0;
    const base = itemsTotal - promoDiscount;
    const raw = reward.type === "percentage" ? Math.floor((base * reward.value) / 100) : reward.value;
    return Math.max(0, Math.min(raw, base));
  }, [loyalty, form.rewardId, itemsTotal, promoDiscount]);

  const deliveryCost = useMemo(() => {
    if (form.orderType !== "delivery" || !snack || delivery.outOfZone) return 0;
    if (delivery.distanceKm === null) return snack.deliveryBasePrice;
    return snack.deliveryBasePrice + Math.ceil(delivery.distanceKm) * snack.deliveryPricePerKm;
  }, [form.orderType, snack, delivery]);

  const totals: Totals = {
    items: itemsTotal,
    promoDiscount,
    rewardDiscount,
    delivery: deliveryCost,
    total: itemsTotal - promoDiscount - rewardDiscount + deliveryCost,
  };

  // ----------------------------------------------------------------- Actions
  const changeForm = (patch: Partial<OrderForm>) => {
    setForm(prev => ({ ...prev, ...patch }));
    // Un code promo dépend de l'email et du panier : toute modification demande une nouvelle vérification
    if ("promoCode" in patch || "customerEmail" in patch) setPromo({ status: "idle", discount: 0 });
    if ("deliveryAddress" in patch || patch.orderType === "pickup") {
      setDelivery({ checking: false, distanceKm: null, outOfZone: false, lat: null, lng: null });
    }
  };

  const addItem = (item: CartItem) => {
    setCart(prev => addToCart(prev, item));
    setPromo({ status: "idle", discount: 0 });
    setCustomizing(null);
    toast.success(`${item.quantity} × ${item.name} ajouté au panier`);
  };

  const quickAdd = (product: MenuProduct) => {
    if (variantsFor(product.id).length > 0 || supplementsFor(product.id).length > 0) {
      setCustomizing(product);
    } else {
      addItem({ key: `${product.id}-${Date.now()}`, productId: product.id, name: product.name, unitPrice: product.effectivePrice, quantity: 1, supplements: [] });
    }
  };

  const changeQuantity = (key: string, delta: number) => {
    setCart(prev => prev.map(item => (item.key === key ? { ...item, quantity: Math.min(50, item.quantity + delta) } : item)).filter(item => item.quantity > 0));
    setPromo({ status: "idle", discount: 0 });
  };
  const removeItem = (key: string) => {
    setCart(prev => prev.filter(item => item.key !== key));
    setPromo({ status: "idle", discount: 0 });
  };

  const applyPromo = async () => {
    if (!snack || !form.promoCode.trim() || !isEmail(form.customerEmail)) return;
    setPromo({ status: "checking", discount: 0 });
    try {
      const result = await utils.promoCodes.preview.fetch({
        code: form.promoCode.trim(),
        snackSlug: snack.slug,
        customerEmail: form.customerEmail.trim(),
        itemsTotal,
      });
      if (result.valid) {
        setPromo({ status: "valid", discount: result.discountAmount });
        toast.success(`Code promo appliqué : -${euro(result.discountAmount)}`);
      } else {
        setPromo({ status: "invalid", discount: 0, message: result.error });
      }
    } catch {
      setPromo({ status: "invalid", discount: 0, message: "Vérification impossible, réessayez" });
    }
  };

  // Géocodage de l'adresse (OpenStreetMap) pour estimer les frais ; le serveur recalcule à la commande
  const locateAddress = async () => {
    if (!snack || !form.deliveryAddress.trim()) return;
    setDelivery(prev => ({ ...prev, checking: true }));
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(form.deliveryAddress)}&format=json&limit=1`,
      );
      const [place] = (await response.json()) as Array<{ lat: string; lon: string }>;
      if (!place) {
        toast.error("Adresse introuvable, vérifiez votre saisie");
        setDelivery({ checking: false, distanceKm: null, outOfZone: false, lat: null, lng: null });
        return;
      }
      const lat = parseFloat(place.lat);
      const lng = parseFloat(place.lon);
      const restaurantLat = parseFloat(snack.restaurantLat ?? "");
      const restaurantLng = parseFloat(snack.restaurantLng ?? "");
      if (!Number.isFinite(restaurantLat) || !Number.isFinite(restaurantLng)) {
        setDelivery({ checking: false, distanceKm: null, outOfZone: false, lat, lng });
        return;
      }
      const distanceKm = haversineKm(restaurantLat, restaurantLng, lat, lng);
      setDelivery({ checking: false, distanceKm, outOfZone: distanceKm > snack.deliveryMaxKm, lat, lng });
    } catch {
      toast.error("Impossible de localiser l'adresse pour le moment");
      setDelivery(prev => ({ ...prev, checking: false }));
    }
  };

  const createOrder = trpc.orders.create.useMutation({
    onSuccess: data => {
      if (data.paymentUrl) {
        // Paiement en ligne : direction la page sécurisée du prestataire
        window.location.href = data.paymentUrl;
        return;
      }
      setPlacedOrder({ orderNumber: data.orderNumber, pickupTime: form.pickupTime, delivery: form.orderType === "delivery" });
      setCart([]);
      setShowCart(false);
      window.scrollTo({ top: 0 });
    },
    onError: error => {
      toast.error(error.message || "La commande n'a pas pu être envoyée");
      // Un créneau a pu se remplir entre-temps
      void utils.orders.getAvailableSlots.invalidate();
    },
  });
  // Pendant la redirection vers le paiement, le bouton reste désactivé
  const submitting = createOrder.isPending || (createOrder.isSuccess && !!createOrder.data?.paymentUrl);

  const submit = () => {
    if (!snack) return;
    if (cart.length === 0) return void toast.error("Votre panier est vide");
    if (!form.customerName.trim()) return void toast.error("Indiquez votre nom");
    if (!form.customerPhone.trim() && !form.customerEmail.trim()) return void toast.error("Indiquez un téléphone ou un email pour vous joindre");
    if (form.customerEmail.trim() && !isEmail(form.customerEmail)) return void toast.error("L'adresse email semble incorrecte");
    if (form.orderType === "delivery" && !form.deliveryAddress.trim()) return void toast.error("Indiquez votre adresse de livraison");
    if (form.orderType === "delivery" && delivery.outOfZone) return void toast.error("Cette adresse est hors de la zone de livraison");
    if (!form.pickupTime) return void toast.error("Choisissez une heure");

    createOrder.mutate({
      snackSlug: snack.slug,
      customerName: form.customerName.trim(),
      customerPhone: form.customerPhone.trim() || undefined,
      customerEmail: form.customerEmail.trim() || undefined,
      pickupTime: new Date(form.pickupTime),
      notes: form.notes.trim() || undefined,
      orderType: form.orderType,
      deliveryAddress: form.orderType === "delivery" ? form.deliveryAddress.trim() : undefined,
      deliveryCustomerLat: delivery.lat ?? undefined,
      deliveryCustomerLng: delivery.lng ?? undefined,
      items: cart.map(item => ({
        productId: item.productId,
        variantId: item.variantId,
        quantity: item.quantity,
        comment: item.comment,
        supplements: item.supplements.map(s => ({ id: s.id })),
      })),
      promoCode: promo.status === "valid" ? form.promoCode.trim() : undefined,
      rewardId: rewardDiscount > 0 ? (form.rewardId ?? undefined) : undefined,
      payOnline: snack.paymentMode === "choice" ? form.payOnline : undefined,
    });
  };

  const scrollToCategory = (categoryId: number) => {
    document.getElementById(`category-${categoryId}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
    setActiveCategoryId(categoryId);
  };

  // La catégorie visible à l'écran est mise en avant dans la navigation
  useEffect(() => {
    if (productsByCategory.length === 0) return;
    const observer = new IntersectionObserver(
      entries => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const categoryId = parseInt(entry.target.id.replace("category-", ""), 10);
          setActiveCategoryId(categoryId);
          document.querySelector(`[data-category-chip="${categoryId}"]`)?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
        }
      },
      { rootMargin: "-120px 0px -55% 0px" },
    );
    for (const { category } of productsByCategory) {
      const element = document.getElementById(`category-${category.id}`);
      if (element) observer.observe(element);
    }
    return () => observer.disconnect();
  }, [productsByCategory]);

  // ------------------------------------------------------------ États simples
  if (!slug || snackLoading || productsLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
      </div>
    );
  }

  if (!snack) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <Card className="max-w-md w-full">
          <CardHeader>
            <CardTitle>Restaurant introuvable</CardTitle>
            <CardDescription>Cette adresse ne correspond à aucun restaurant. Vérifiez le lien que l'on vous a transmis.</CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  if (placedOrder) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-panel px-4 py-8">
        <Card className="max-w-lg w-full">
          <CardHeader className="text-center">
            <div className="mx-auto mb-4 bg-green-100 p-3 rounded-full w-fit">
              <CheckCircle className="h-12 w-12 text-green-600" />
            </div>
            <CardTitle className="text-2xl">Commande envoyée !</CardTitle>
            <CardDescription className="text-base">{snack.name} a bien reçu votre commande et va la valider.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="bg-gray-50 p-4 rounded-lg text-center">
              <p className="text-sm text-gray-600 mb-1">Numéro de commande</p>
              <p className="text-2xl font-bold" style={{ color: themeColor }}>{placedOrder.orderNumber}</p>
            </div>
            <div className="bg-blue-50 border border-blue-200 p-4 rounded-lg text-center">
              <p className="flex items-center justify-center gap-2 font-semibold text-blue-900">
                <Clock className="h-5 w-5 text-blue-600" />
                {placedOrder.delivery ? "Livraison prévue" : "Retrait prévu"} vers {hourMinute(placedOrder.pickupTime)}
              </p>
            </div>
            <Button onClick={() => navigate(`/track/${placedOrder.orderNumber}`)} className="w-full text-white" size="lg" style={{ background: themeColor }}>
              Suivre ma commande
            </Button>
            <Button onClick={() => { setPlacedOrder(null); setForm(prev => ({ ...prev, pickupTime: "", notes: "", promoCode: "", rewardId: null })); }} variant="outline" className="w-full">
              Revenir au menu
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const panel = (idPrefix: string) => (
    <OrderPanel
      idPrefix={idPrefix}
      snack={snack}
      themeColor={themeColor}
      cart={cart}
      onQuantity={changeQuantity}
      onRemove={removeItem}
      form={form}
      onChange={changeForm}
      totals={totals}
      slots={slots}
      loyalty={loyalty}
      promo={promo}
      onApplyPromo={applyPromo}
      delivery={delivery}
      onLocateAddress={locateAddress}
      submitting={submitting}
      onSubmit={submit}
    />
  );

  const productCard = (product: MenuProduct) => (
    <Card key={product.id} className="hover:shadow-md transition-shadow flex flex-col">
      <CardHeader>
        <div className="relative w-full h-40 rounded-md overflow-hidden bg-gray-100 mb-3">
          {product.imageUrl ? (
            <img src={product.imageUrl} alt={product.name} loading="lazy" className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <Package className="h-16 w-16 text-gray-300" />
            </div>
          )}
          {(product.isDailySpecial || product.promoActive) && (
            <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold text-white shadow" style={{ background: themeColor }}>
              {product.isDailySpecial ? (<><Star className="h-3 w-3 fill-white" /> Plat du jour</>) : "Promo"}
            </span>
          )}
        </div>
        <CardTitle className="text-lg">{product.name}</CardTitle>
        {product.description && <CardDescription className="text-sm">{product.description}</CardDescription>}
      </CardHeader>
      <CardContent className="mt-auto">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-baseline gap-2">
            <span className="text-xl font-bold" style={{ color: themeColor }}>{euro(product.effectivePrice)}</span>
            {product.promoActive && <span className="text-sm text-gray-400 line-through">{euro(product.price)}</span>}
          </span>
          <Button size="sm" onClick={() => quickAdd(product)} className="text-white" style={{ background: themeColor }}>
            <Plus className="h-4 w-4 mr-1" />
            Ajouter
          </Button>
        </div>
      </CardContent>
    </Card>
  );

  return (
    <div className="min-h-screen pb-24 lg:pb-0 animate-in fade-in duration-300" style={{ background: `linear-gradient(to bottom right, ${themeColor}08, ${themeColor}12, ${themeColor}06)` }}>
      {/* ----------------------------------------------------------- En-tête */}
      <header className="bg-white border-b shadow-sm sticky top-0 z-40">
        <div className="container py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {snack.logoUrl && <img src={snack.logoUrl} alt="" className="h-14 w-14 rounded-xl object-cover flex-shrink-0" />}
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-bold truncate">{snack.name}</h1>
              {snack.address && <p className="text-xs sm:text-sm text-gray-500 truncate">{snack.address}</p>}
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={() => navigate("/track")} className="flex-shrink-0">
            <ClipboardList className="h-4 w-4 sm:mr-2" />
            <span className="hidden sm:inline">Suivre une commande</span>
          </Button>
        </div>

        {/* Catégories (mobile et tablette) */}
        <nav className="lg:hidden border-t overflow-x-auto scrollbar-hide" aria-label="Catégories">
          <div className="container flex gap-2 py-2 min-w-max">
            {productsByCategory.map(({ category }) => {
              const active = activeCategoryId === category.id;
              return (
                <button
                  key={category.id}
                  data-category-chip={category.id}
                  onClick={() => scrollToCategory(category.id)}
                  className={`px-4 py-1.5 rounded-full text-sm font-medium whitespace-nowrap border transition-colors ${active ? "text-white border-transparent" : "bg-white text-gray-700 border-gray-200"}`}
                  style={active ? { background: themeColor } : undefined}
                >
                  {category.name}
                </button>
              );
            })}
          </div>
        </nav>
      </header>

      {!snack.isActive && (
        <div className="bg-orange-50 border-b border-orange-200 text-orange-900 text-sm text-center px-4 py-3">
          Ce restaurant ne prend pas de commandes en ligne pour le moment.
        </div>
      )}

      <div className="container py-6 lg:py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Catégories (ordinateur) */}
          <aside className="hidden lg:block lg:col-span-2">
            <nav className="sticky top-28 space-y-1" aria-label="Catégories">
              <h2 className="font-semibold text-xs text-gray-500 uppercase tracking-wide mb-3">Catégories</h2>
              {productsByCategory.map(({ category, items }) => {
                const active = activeCategoryId === category.id;
                return (
                  <button
                    key={category.id}
                    onClick={() => scrollToCategory(category.id)}
                    className={`w-full flex items-center justify-between text-left px-3 py-2.5 rounded-lg text-sm transition-colors ${active ? "font-semibold" : "hover:bg-white text-gray-700"}`}
                    style={active ? { backgroundColor: `${themeColor}15`, color: themeColor } : undefined}
                  >
                    <span>{category.name}</span>
                    <Badge variant="outline" className="ml-2" style={active ? { backgroundColor: themeColor, color: "white", borderColor: "transparent" } : undefined}>
                      {items.length}
                    </Badge>
                  </button>
                );
              })}
            </nav>
          </aside>

          {/* Menu */}
          <main className="lg:col-span-6 space-y-10">
            {snack.description && <p className="text-gray-600">{snack.description}</p>}

            {dailySpecials.length > 0 && (
              <section>
                <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
                  <Star className="h-6 w-6 text-yellow-500 fill-yellow-500" />
                  À ne pas manquer
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">{dailySpecials.map(productCard)}</div>
              </section>
            )}

            {productsByCategory.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center text-gray-600">Le menu sera bientôt disponible.</CardContent>
              </Card>
            ) : (
              productsByCategory.map(({ category, items }) => (
                <section key={category.id} id={`category-${category.id}`} className="scroll-mt-40 lg:scroll-mt-28">
                  <h2 className="text-2xl font-bold mb-1">{category.name}</h2>
                  {category.description && <p className="text-gray-600 mb-3">{category.description}</p>}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-3">{items.map(productCard)}</div>
                </section>
              ))
            )}
          </main>

          {/* Panier et formulaire (ordinateur) */}
          <aside className="hidden lg:block lg:col-span-4">
            <Card className="sticky top-28 max-h-[calc(100vh-8rem)] overflow-y-auto scrollbar-hide">
              <CardContent>{panel("desktop")}</CardContent>
            </Card>
          </aside>
        </div>
      </div>

      {/* Barre panier (mobile) */}
      {cart.length > 0 && (
        <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 p-3 bg-white/95 backdrop-blur border-t shadow-[0_-4px_16px_rgba(0,0,0,0.08)]">
          <Button onClick={() => setShowCart(true)} size="lg" className="w-full text-white justify-between" style={{ background: themeColor }}>
            <span className="flex items-center gap-2">
              <ShoppingCart className="h-5 w-5" />
              Voir mon panier ({cartCount(cart)})
            </span>
            <span className="font-bold">{euro(totals.total)}</span>
          </Button>
        </div>
      )}

      <Dialog open={showCart} onOpenChange={setShowCart}>
        <DialogContent className="max-h-[90vh] overflow-y-auto scrollbar-hide w-[calc(100vw-1.5rem)] sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Ma commande</DialogTitle>
            <DialogDescription>Vérifiez votre panier, puis indiquez vos coordonnées.</DialogDescription>
          </DialogHeader>
          {panel("mobile")}
        </DialogContent>
      </Dialog>

      {customizing && (
        <CustomizeDialog
          product={customizing}
          variants={variantsFor(customizing.id)}
          supplements={supplementsFor(customizing.id)}
          themeColor={themeColor}
          onClose={() => setCustomizing(null)}
          onAdd={addItem}
        />
      )}

      {/* Mentions légales et CGV du restaurant */}
      <Dialog open={legal !== null} onOpenChange={open => !open && setLegal(null)}>
        <DialogContent className="max-w-2xl max-h-[85vh]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Scale className="h-5 w-5" />
              {legal === "mentions" ? "Mentions légales" : "Conditions générales de vente"}
            </DialogTitle>
            <DialogDescription>{snack.legalName || snack.name}</DialogDescription>
          </DialogHeader>
          <ScrollArea className="max-h-[60vh] pr-4">
            <div className="whitespace-pre-wrap text-sm text-gray-700 leading-relaxed">
              {legal === "mentions"
                ? snack.legalText || [snack.legalName || snack.name, snack.address, snack.siret && `SIRET : ${snack.siret}`, snack.tva && `TVA : ${snack.tva}`, snack.phone, snack.email].filter(Boolean).join("\n")
                : snack.cguText || "Les conditions générales de vente ne sont pas encore renseignées par ce restaurant."}
            </div>
          </ScrollArea>
        </DialogContent>
      </Dialog>

      {/* --------------------------------------------------------- Pied de page */}
      <footer className="border-t mt-12 bg-white/70">
        <div className="container py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-sm text-gray-500">
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1">
            <button type="button" onClick={() => setLegal("mentions")} className="hover:text-gray-900">Mentions légales</button>
            <button type="button" onClick={() => setLegal("cgu")} className="hover:text-gray-900">CGV</button>
            <a href={`/mes-donnees?r=${encodeURIComponent(snack.slug)}`} className="hover:text-gray-900">Mes données personnelles</a>
            <a href={`/fidelite?r=${encodeURIComponent(snack.slug)}`} className="hover:text-gray-900">Fidélité</a>
          </div>
          <a href="https://snackflow.fr" target="_blank" rel="noopener noreferrer" className="text-xs text-gray-400 hover:text-gray-600">
            Propulsé par SnackFlow
          </a>
        </div>
      </footer>

      {showScrollTop && (
        <button
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          className="fixed bottom-24 lg:bottom-6 right-4 z-30 p-3 text-white rounded-full shadow-lg transition-transform hover:scale-110"
          style={{ background: themeColor }}
          aria-label="Remonter en haut de la page"
        >
          <ArrowUp className="h-5 w-5" />
        </button>
      )}

      <PWAInstallPrompt />
    </div>
  );
}
