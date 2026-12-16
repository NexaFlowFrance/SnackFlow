import { useState, useRef, useCallback } from "react";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Wand2,
  Camera,
  Upload,
  Beef,
  Beer,
  Croissant,
  Globe,
  Pizza,
  Star,
  ArrowLeft,
  ArrowRight,
  Check,
  Loader2,
  Trash2,
  Sparkles,
  Store,
  User,
  UtensilsCrossed,
  Image as ImageIcon,
  AlertCircle,
  Edit3,
} from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";

// ============================================================================
// Types
// ============================================================================

interface MenuItem {
  id: string;
  name: string;
  description: string;
  price: number; // cents
  category: string;
  imageBase64?: string;  // base64 temporary (preview only)
  imageUrl?: string;     // URL serveur définitive (après upload)
  imageGenerating?: boolean;
  imageError?: string;
  selected: boolean;
}

interface SnackInfo {
  name: string;
  slug: string;
  email: string;
  phone: string;
  address: string;
  logoBase64?: string;
  logoMimeType?: string;
  logoPreview?: string;
}

interface OwnerInfo {
  email: string;
  name: string;
  password: string;
  confirmPassword: string;
  createNewOwner: boolean;
}

const STEPS = [
  { id: 1, label: "Snack", icon: Store },
  { id: 2, label: "Propriétaire", icon: User },
  { id: 3, label: "Menu IA", icon: Camera },
  { id: 4, label: "Images", icon: ImageIcon },
  { id: 5, label: "Confirmer", icon: Check },
];

// ============================================================================
// Helpers
// ============================================================================

function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .substring(0, 50);
}

function formatPrice(cents: number): string {
  return (cents / 100).toFixed(2) + " €";
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      // Remove data URL prefix
      const base64 = result.split(",")[1];
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// ============================================================================
// Step 1 – Infos snack
// ============================================================================

function StepSnackInfo({
  data,
  onChange,
}: {
  data: SnackInfo;
  onChange: (d: Partial<SnackInfo>) => void;
}) {
  const logoInputRef = useRef<HTMLInputElement>(null);

  const handleLogoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Logo trop lourd (max 5 Mo)");
      return;
    }
    const b64 = await fileToBase64(file);
    const preview = URL.createObjectURL(file);
    onChange({
      logoBase64: b64,
      logoMimeType: file.type as SnackInfo["logoMimeType"],
      logoPreview: preview,
    });
  };

  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold flex items-center gap-2">
        <Store className="h-5 w-5 text-primary" />
        Informations du restaurant
      </h3>

      {/* Logo */}
      <div className="flex items-center gap-4">
        <div
          className="w-20 h-20 border-2 border-dashed border-gray-300 rounded-lg flex items-center justify-center cursor-pointer hover:border-[#fb575d] transition-colors overflow-hidden"
          onClick={() => logoInputRef.current?.click()}
        >
          {data.logoPreview ? (
            <img src={data.logoPreview} alt="Logo" className="w-full h-full object-contain" />
          ) : (
            <Upload className="h-6 w-6 text-gray-400" />
          )}
        </div>
        <div>
          <p className="text-sm font-medium">Logo du restaurant</p>
          <p className="text-xs text-gray-500">JPG, PNG ou WebP · max 5 Mo</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-1"
            onClick={() => logoInputRef.current?.click()}
          >
            Choisir un fichier
          </Button>
        </div>
        <input
          ref={logoInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={handleLogoChange}
        />
      </div>

      {/* Name + Slug */}
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1">
          <Label>
            Nom du restaurant <span className="text-red-500">*</span>
          </Label>
          <Input
            value={data.name}
            onChange={(e) => {
              const name = e.target.value;
              onChange({ name, slug: slugify(name) });
            }}
            placeholder="Le Kebab du Coin"
          />
        </div>
        <div className="space-y-1">
          <Label>
            Slug URL <span className="text-red-500">*</span>
          </Label>
          <Input
            value={data.slug}
            onChange={(e) => onChange({ slug: slugify(e.target.value) })}
            placeholder="le-kebab-du-coin"
          />
          <p className="text-xs text-gray-400">/{data.slug || "..."}</p>
        </div>
      </div>

      {/* Contact */}
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1">
          <Label>Email</Label>
          <Input
            type="email"
            value={data.email}
            onChange={(e) => onChange({ email: e.target.value })}
            placeholder="contact@restaurant.com"
          />
        </div>
        <div className="space-y-1">
          <Label>Téléphone</Label>
          <Input
            value={data.phone}
            onChange={(e) => onChange({ phone: e.target.value })}
            placeholder="06 12 34 56 78"
          />
        </div>
      </div>

      <div className="space-y-1">
        <Label>Adresse</Label>
        <Input
          value={data.address}
          onChange={(e) => onChange({ address: e.target.value })}
          placeholder="12 rue des Rosiers, 75004 Paris"
        />
      </div>
    </div>
  );
}

// ============================================================================
// Step 2 – Propriétaire
// ============================================================================

function StepOwnerInfo({
  data,
  onChange,
}: {
  data: OwnerInfo;
  onChange: (d: Partial<OwnerInfo>) => void;
}) {
  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold flex items-center gap-2">
        <User className="h-5 w-5 text-primary" />
        Compte propriétaire
      </h3>

      {/* Toggle */}
      <div className="flex gap-3">
        <Button
          type="button"
          variant={data.createNewOwner ? "default" : "outline"}
          size="sm"
          onClick={() => onChange({ createNewOwner: true })}
          className={data.createNewOwner ? "" : ""}
        >
          Créer un nouveau compte
        </Button>
        <Button
          type="button"
          variant={!data.createNewOwner ? "default" : "outline"}
          size="sm"
          onClick={() => onChange({ createNewOwner: false })}
          className={!data.createNewOwner ? "" : ""}
        >
          Compte existant
        </Button>
      </div>

      {data.createNewOwner ? (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <Label>
                Nom complet <span className="text-red-500">*</span>
              </Label>
              <Input
                value={data.name}
                onChange={(e) => onChange({ name: e.target.value })}
                placeholder="Jean Dupont"
              />
            </div>
            <div className="space-y-1">
              <Label>
                Email <span className="text-red-500">*</span>
              </Label>
              <Input
                type="email"
                value={data.email}
                onChange={(e) => onChange({ email: e.target.value })}
                placeholder="jean@restaurant.com"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <Label>
                Mot de passe <span className="text-red-500">*</span>
              </Label>
              <Input
                type="password"
                value={data.password}
                onChange={(e) => onChange({ password: e.target.value })}
                placeholder="Min. 8 caractères"
              />
            </div>
            <div className="space-y-1">
              <Label>Confirmer le mot de passe</Label>
              <Input
                type="password"
                value={data.confirmPassword}
                onChange={(e) => onChange({ confirmPassword: e.target.value })}
                placeholder="Répétez le mot de passe"
              />
            </div>
          </div>
          {data.password && data.confirmPassword && data.password !== data.confirmPassword && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>Les mots de passe ne correspondent pas</AlertDescription>
            </Alert>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="space-y-1">
            <Label>
              Email du compte existant <span className="text-red-500">*</span>
            </Label>
            <Input
              type="email"
              value={data.email}
              onChange={(e) => onChange({ email: e.target.value })}
              placeholder="jean@restaurant.com"
            />
          </div>
          <p className="text-sm text-gray-500">
            Le restaurant sera associé au compte avec cet email. Le compte doit déjà exister.
          </p>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// Step 3 – Analyse menu IA
// ============================================================================

function StepMenuAnalysis({
  menuItems,
  onItemsExtracted,
  onItemsAppended,
  onItemToggle,
  onItemEdit,
  onItemDelete,
}: {
  menuItems: MenuItem[];
  onItemsExtracted: (items: MenuItem[]) => void;
  onItemsAppended: (items: MenuItem[]) => void;
  onItemToggle: (id: string) => void;
  onItemEdit: (id: string, field: keyof MenuItem, value: string | number) => void;
  onItemDelete: (id: string) => void;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [photoPreviews, setPhotoPreviews] = useState<string[]>([]);
  const [analyzingCount, setAnalyzingCount] = useState(0);
  const [editingId, setEditingId] = useState<string | null>(null);
  const hasExtractedRef = useRef(false);

  const analyzeMenu = trpc.support.analyzeMenuPhoto.useMutation({
    onSuccess: (data) => {
      const items: MenuItem[] = data.items.map((item, i) => ({
        id: `item-${i}-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        name: item.name,
        description: item.description,
        price: item.price,
        category: item.category,
        selected: true,
      }));
      if (!hasExtractedRef.current) {
        hasExtractedRef.current = true;
        onItemsExtracted(items);
      } else {
        onItemsAppended(items);
      }
      toast.success(`${items.length} plats extraits !`);
      setAnalyzingCount((n) => Math.max(0, n - 1));
    },
    onError: (err) => {
      toast.error(`Erreur analyse menu : ${err.message}`);
      setAnalyzingCount((n) => Math.max(0, n - 1));
    },
  });

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) {
      toast.error("Image trop lourde (max 20 Mo)");
      return;
    }
    // reset input so same file can be re-uploaded
    e.target.value = "";

    const preview = URL.createObjectURL(file);
    setPhotoPreviews((prev) => [...prev, preview]);
    setAnalyzingCount((n) => n + 1);

    const b64 = await fileToBase64(file);
    analyzeMenu.mutate({
      base64Image: b64,
      mimeType: file.type as "image/jpeg" | "image/jpg" | "image/png" | "image/webp",
    });
  };

  const selectedCount = menuItems.filter((i) => i.selected).length;

  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold flex items-center gap-2">
        <Wand2 className="h-5 w-5 text-primary" />
        Analyse du menu par IA
      </h3>

      {/* Upload zone — première photo */}
      {photoPreviews.length === 0 && (
        <div
          className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center cursor-pointer hover:border-[#fb575d] hover:bg-red-50/30 transition-all"
          onClick={() => fileInputRef.current?.click()}
        >
          <Camera className="h-12 w-12 text-gray-400 mx-auto mb-3" />
          <p className="font-medium text-gray-700">Prenez ou uploadez une photo du menu</p>
          <p className="text-sm text-gray-500 mt-1">JPG, PNG, WebP · max 20 Mo</p>
        </div>
      )}

      {/* Miniatures des photos déjà uploadées */}
      {photoPreviews.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm font-medium text-gray-600">
            {photoPreviews.length} photo{photoPreviews.length > 1 ? "s" : ""} analysée{photoPreviews.length > 1 ? "s" : ""}
          </p>
          <div className="flex flex-wrap gap-2">
            {photoPreviews.map((src, idx) => (
              <img
                key={idx}
                src={src}
                alt={`Menu ${idx + 1}`}
                className="h-20 w-20 object-cover rounded border border-gray-200"
              />
            ))}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-1"
            onClick={() => fileInputRef.current?.click()}
          >
            <Camera className="h-4 w-4 mr-1" />
            Ajouter une autre page du menu
          </Button>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/jpg,image/png,image/webp"
        className="hidden"
        onChange={handlePhotoUpload}
        capture="environment"
      />

      {/* Analyse en cours */}
      {analyzingCount > 0 && (
        <div className="flex items-center gap-3 p-4 bg-blue-50 rounded-lg border border-blue-200">
          <Loader2 className="h-5 w-5 animate-spin text-blue-600 shrink-0" />
          <div>
            <p className="font-medium text-blue-800">Analyse en cours{analyzingCount > 1 ? ` (${analyzingCount} photos)` : ""}...</p>
            <p className="text-sm text-blue-600">GPT-4o Vision analyse votre menu</p>
          </div>
        </div>
      )}

      {/* Résultats */}
      {menuItems.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="font-medium text-gray-700">
              <span className="text-primary font-bold">{menuItems.length}</span> plats extraits ·{" "}
              <span className="text-green-600">{selectedCount}</span> sélectionnés
            </p>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => menuItems.forEach((i) => !i.selected && onItemToggle(i.id))}
              >
                Tout sélectionner
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => menuItems.forEach((i) => i.selected && onItemToggle(i.id))}
              >
                Tout désélectionner
              </Button>
            </div>
          </div>

          <div className="border rounded-lg overflow-hidden max-h-80 overflow-y-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10"><span className="sr-only">Inclure</span></TableHead>
                  <TableHead>Nom</TableHead>
                  <TableHead>Catégorie</TableHead>
                  <TableHead>Prix</TableHead>
                  <TableHead className="w-16"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {menuItems.map((item) => (
                  <TableRow
                    key={item.id}
                    className={item.selected ? "" : "opacity-40 bg-gray-50"}
                  >
                    <TableCell>
                      <input
                        type="checkbox"
                        checked={item.selected}
                        onChange={() => onItemToggle(item.id)}
                        className="cursor-pointer w-4 h-4"
                      />
                    </TableCell>
                    <TableCell>
                      {editingId === item.id ? (
                        <Input
                          value={item.name}
                          onChange={(e) => onItemEdit(item.id, "name", e.target.value)}
                          onBlur={() => setEditingId(null)}
                          autoFocus
                          className="h-7 text-sm"
                        />
                      ) : (
                        <div className="flex items-center gap-1">
                          <span className="text-sm font-medium">{item.name}</span>
                          <button
                            onClick={() => setEditingId(item.id)}
                            className="text-gray-400 hover:text-gray-600 ml-1"
                          >
                            <Edit3 className="h-3 w-3" />
                          </button>
                        </div>
                      )}
                      {item.description && (
                        <p className="text-xs text-gray-400 truncate max-w-[200px]">
                          {item.description}
                        </p>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary" className="text-xs">
                        {item.category}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {editingId === `${item.id}-price` ? (
                        <Input
                          type="number"
                          value={(item.price / 100).toFixed(2)}
                          onChange={(e) =>
                            onItemEdit(item.id, "price", Math.round(parseFloat(e.target.value) * 100))
                          }
                          onBlur={() => setEditingId(null)}
                          autoFocus
                          className="h-7 text-sm w-20"
                          step="0.01"
                        />
                      ) : (
                        <button
                          onClick={() => setEditingId(`${item.id}-price`)}
                          className="text-sm font-medium text-gray-700 hover:text-primary flex items-center gap-1"
                        >
                          {formatPrice(item.price)}
                          <Edit3 className="h-3 w-3 text-gray-400" />
                        </button>
                      )}
                    </TableCell>
                    <TableCell>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 w-7 p-0 text-red-400 hover:text-red-600"
                        onClick={() => onItemDelete(item.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {menuItems.length === 0 && analyzingCount === 0 && photoPreviews.length === 0 && (
        <Alert>
          <UtensilsCrossed className="h-4 w-4" />
          <AlertDescription>
            Prenez une photo du menu papier, de l'ardoise, ou d'un menu affiché. L'IA extraira
            automatiquement les plats, prix et catégories.
          </AlertDescription>
        </Alert>
      )}
    </div>
  );
}

// ============================================================================
// Step 4 – Génération d'images DALL-E
// ============================================================================

const IMAGE_STYLES = [
  {
    id: "fastfood" as const,
    label: "Fast-food / Snack",
    icon: Beef,
    description: "Plateau kraft, éclairage vif, style snack urbain",
  },
  {
    id: "gastro" as const,
    label: "Gastronomique",
    icon: Star,
    description: "Assiette fine, fond sombre élégant, dressage Michelin",
  },
  {
    id: "bistrot" as const,
    label: "Bistrot français",
    icon: Croissant,
    description: "Nappe lin, lumière naturelle, ambiance bistrot traditionnel",
  },
  {
    id: "brasserie" as const,
    label: "Brasserie",
    icon: Beer,
    description: "Zinc, bois chaud, cuisine généreuse et conviviale",
  },
  {
    id: "trattoria" as const,
    label: "Pizza / Trattoria",
    icon: Pizza,
    description: "Planche rustique, herbes fraîches, bougie, style italien",
  },
  {
    id: "mondial" as const,
    label: "Cuisine du monde",
    icon: Globe,
    description: "Bols colorés, épices exotiques, présentation ethnique",
  },
] as const;

type ImageStyleId = typeof IMAGE_STYLES[number]["id"];

function StepGenerateImages({
  menuItems,
  onImageGenerated,
}: {
  menuItems: MenuItem[];
  onImageGenerated: (id: string, b64: string | null, imageUrl: string | null, error?: string) => void;
}) {
  const [generating, setGenerating] = useState(false);
  const [progress, setProgress] = useState(0);
  const [imageStyle, setImageStyle] = useState<ImageStyleId>("fastfood");

  const generateImage = trpc.support.generateProductImage.useMutation();

  const selectedItems = menuItems.filter((i) => i.selected);

  const generateAll = useCallback(async () => {
    setGenerating(true);
    setProgress(0);

    for (let i = 0; i < selectedItems.length; i++) {
      const item = selectedItems[i];
      if (item.imageBase64 || item.imageUrl) continue; // Already generated

      try {
        const result = await generateImage.mutateAsync({
          productName: item.name,
          productDescription: item.description,
          category: item.category,
          imageStyle,
        });
        onImageGenerated(item.id, result.b64Image, result.imageUrl ?? null);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Erreur inconnue";
        onImageGenerated(item.id, null, null, msg);
      }

      setProgress(Math.round(((i + 1) / selectedItems.length) * 100));
    }

    setGenerating(false);
    toast.success("Génération d'images terminée !");
  }, [selectedItems, generateImage, onImageGenerated, imageStyle]);

  const itemsWithImages = selectedItems.filter((i) => i.imageBase64 || i.imageUrl).length;
  const itemsWithErrors = selectedItems.filter((i) => i.imageError).length;

  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold flex items-center gap-2">
        <Sparkles className="h-5 w-5 text-primary" />
        Génération d'images par IA
      </h3>

      <Alert>
        <Sparkles className="h-4 w-4" />
        <AlertDescription>
          DALL-E 3 HD va générer une photo ultra-réaliste pour chaque plat sélectionné.
          <strong> Coût estimé :</strong> ~0,04 $/image · {selectedItems.length} plats ={" "}
          ~{(selectedItems.length * 0.04).toFixed(2)} $
        </AlertDescription>
      </Alert>

      {/* Style / thème de fond */}
      <div className="space-y-2">
        <Label className="text-sm font-medium">Thème visuel des photos</Label>
        <div className="grid grid-cols-2 gap-2">
          {IMAGE_STYLES.map((style) => (
            <button
              key={style.id}
              type="button"
              onClick={() => setImageStyle(style.id)}
              className={`flex items-start gap-2 rounded-lg border p-3 text-left transition-all ${
                imageStyle === style.id
                  ? "border-[#fb575d] bg-[#fff5f5] ring-1 ring-[#fb575d]"
                  : "border-gray-200 hover:border-gray-300 hover:bg-gray-50"
              }`}
            >
              <style.icon className="mt-0.5 size-5 shrink-0 text-primary" />
              <div>
                <p className="text-sm font-medium leading-tight">{style.label}</p>
                <p className="text-xs text-gray-500 mt-0.5">{style.description}</p>
              </div>
            </button>
          ))}
        </div>
      </div>

      <div className="flex gap-3">
        <Button
          type="button"
          onClick={generateAll}
          disabled={generating || selectedItems.length === 0}
          
        >
          {generating ? (
            <>
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              Génération en cours...
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4 mr-2" />
              Générer toutes les images ({selectedItems.length})
            </>
          )}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => {/* Skip step */}}
          disabled={generating}
        >
          Passer cette étape
        </Button>
      </div>

      {generating && (
        <div className="space-y-2">
          <Progress value={progress} className="h-2" />
          <p className="text-sm text-gray-500">
            {Math.round((progress / 100) * selectedItems.length)}/{selectedItems.length} images générées
          </p>
        </div>
      )}

      {/* Grid preview */}
      {selectedItems.length > 0 && (
        <div className="grid grid-cols-3 gap-3 max-h-72 overflow-y-auto pr-1">
          {selectedItems.map((item) => (
            <div key={item.id} className="border rounded-lg overflow-hidden relative group">
              {item.imageBase64 ? (
                <img
                  src={`data:image/png;base64,${item.imageBase64}`}
                  alt={item.name}
                  className="w-full h-24 object-cover"
                />
              ) : item.imageGenerating ? (
                <div className="w-full h-24 bg-gray-100 flex items-center justify-center">
                  <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
                </div>
              ) : item.imageError ? (
                <div className="w-full h-24 bg-red-50 flex flex-col items-center justify-center p-2">
                  <AlertCircle className="h-5 w-5 text-red-400 mb-1" />
                  <p className="text-xs text-red-500 text-center line-clamp-2">{item.imageError}</p>
                </div>
              ) : (
                <div className="w-full h-24 bg-gray-100 flex items-center justify-center">
                  <ImageIcon className="h-6 w-6 text-gray-300" />
                </div>
              )}
              <div className="p-1.5">
                <p className="text-xs font-medium truncate">{item.name}</p>
                <p className="text-xs text-gray-400">{formatPrice(item.price)}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {itemsWithImages > 0 && (
        <p className="text-sm text-green-600">
          {itemsWithImages}/{selectedItems.length} images générées
          {itemsWithErrors > 0 && (
            <span className="text-red-500 ml-2">· {itemsWithErrors} erreurs</span>
          )}
        </p>
      )}
    </div>
  );
}

// ============================================================================
// Step 5 – Confirmation
// ============================================================================

function StepConfirm({
  snackInfo,
  ownerInfo,
  menuItems,
}: {
  snackInfo: SnackInfo;
  ownerInfo: OwnerInfo;
  menuItems: MenuItem[];
}) {
  const selectedItems = menuItems.filter((i) => i.selected);
  const categories = Array.from(new Set(selectedItems.map((i) => i.category)));

  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold flex items-center gap-2">
        <Check className="h-5 w-5 text-green-600" />
        Récapitulatif
      </h3>

      <div className="grid grid-cols-2 gap-4">
        {/* Snack */}
        <div className="border rounded-lg p-4 space-y-2">
          <p className="font-semibold text-gray-700 flex items-center gap-2">
            <Store className="h-4 w-4" /> Restaurant
          </p>
          <div className="text-sm space-y-1">
            <p>
              <span className="text-gray-500">Nom :</span> {snackInfo.name}
            </p>
            <p>
              <span className="text-gray-500">Slug :</span>{" "}
              <code className="text-xs bg-gray-100 px-1 rounded">/{snackInfo.slug}</code>
            </p>
            {snackInfo.email && (
              <p>
                <span className="text-gray-500">Email :</span> {snackInfo.email}
              </p>
            )}
            {snackInfo.address && (
              <p>
                <span className="text-gray-500">Adresse :</span> {snackInfo.address}
              </p>
            )}
            {snackInfo.logoPreview && (
              <img
                src={snackInfo.logoPreview}
                alt="Logo"
                className="h-10 object-contain mt-1"
              />
            )}
          </div>
        </div>

        {/* Owner */}
        <div className="border rounded-lg p-4 space-y-2">
          <p className="font-semibold text-gray-700 flex items-center gap-2">
            <User className="h-4 w-4" /> Propriétaire
          </p>
          <div className="text-sm space-y-1">
            {ownerInfo.email ? (
              <>
                <p>
                  <span className="text-gray-500">Email :</span> {ownerInfo.email}
                </p>
                {ownerInfo.createNewOwner && (
                  <>
                    <p>
                      <span className="text-gray-500">Nom :</span> {ownerInfo.name}
                    </p>
                    <Badge variant="secondary">Nouveau compte</Badge>
                  </>
                )}
              </>
            ) : (
              <p className="text-gray-400 italic">Géré par l'administrateur</p>
            )}
          </div>
        </div>
      </div>

      {/* Menu */}
      <div className="border rounded-lg p-4 space-y-2">
        <p className="font-semibold text-gray-700 flex items-center gap-2">
          <UtensilsCrossed className="h-4 w-4" /> Menu · {selectedItems.length} plats ·{" "}
          {categories.length} catégories
        </p>
        <div className="flex flex-wrap gap-2">
          {categories.map((cat) => {
            const count = selectedItems.filter((i) => i.category === cat).length;
            return (
              <Badge key={cat} variant="outline">
                {cat} · {count}
              </Badge>
            );
          })}
        </div>
        {selectedItems.filter((i) => i.imageBase64).length > 0 && (
          <p className="text-sm text-green-600">
            {selectedItems.filter((i) => i.imageBase64).length} images générées par IA
          </p>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// Main Wizard Component
// ============================================================================

interface QuickSnackCreatorProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}

export default function QuickSnackCreator({
  open,
  onOpenChange,
  onSuccess,
}: QuickSnackCreatorProps) {
  const [step, setStep] = useState(1);

  const [snackInfo, setSnackInfo] = useState<SnackInfo>({
    name: "",
    slug: "",
    email: "",
    phone: "",
    address: "",
  });

  const [ownerInfo, setOwnerInfo] = useState<OwnerInfo>({
    email: "",
    name: "",
    password: "",
    confirmPassword: "",
    createNewOwner: true,
  });

  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);

  const createSnackWithMenu = trpc.support.createSnackWithMenu.useMutation({
    onSuccess: (data) => {
      toast.success(
        `Restaurant créé ! ${data.categoriesCreated} catégories · ${data.productsCreated} plats`
      );
      onSuccess?.();
      onOpenChange(false);
      resetWizard();
    },
    onError: (err) => {
      toast.error(`Erreur : ${err.message}`);
    },
  });

  const resetWizard = () => {
    setStep(1);
    setSnackInfo({ name: "", slug: "", email: "", phone: "", address: "" });
    setOwnerInfo({ email: "", name: "", password: "", confirmPassword: "", createNewOwner: true });
    setMenuItems([]);
  };

  // Validation par étape
  const canGoNext = (): boolean => {
    switch (step) {
      case 1:
        return snackInfo.name.trim().length > 0 && snackInfo.slug.trim().length > 0;
      case 2:
        if (!ownerInfo.email) return true; // Skip owner is allowed
        if (ownerInfo.createNewOwner) {
          return (
            ownerInfo.email.length > 0 &&
            ownerInfo.name.length > 0 &&
            ownerInfo.password.length >= 6 &&
            ownerInfo.password === ownerInfo.confirmPassword
          );
        }
        return ownerInfo.email.length > 0;
      case 3:
        return true; // Menu is optional, can proceed without
      case 4:
        return true; // Images are optional
      default:
        return true;
    }
  };

  const handleFinish = () => {
    const selectedItems = menuItems.filter((i) => i.selected);

    createSnackWithMenu.mutate({
      name: snackInfo.name,
      slug: snackInfo.slug,
      email: snackInfo.email || undefined,
      phone: snackInfo.phone || undefined,
      address: snackInfo.address || undefined,
      logoBase64: snackInfo.logoBase64,
      logoMimeType: snackInfo.logoMimeType as any,
      menuItems: selectedItems.map((item) => ({
        name: item.name,
        description: item.description,
        price: item.price,
        category: item.category,
        imageUrl: item.imageUrl, // URL déjà uploadée — on n'envoie plus le blob base64
      })),
      ownerEmail: ownerInfo.email || undefined,
      ownerName: ownerInfo.name || undefined,
      ownerPassword: ownerInfo.createNewOwner && ownerInfo.password ? ownerInfo.password : undefined,
    });
  };

  // Item handlers
  const handleItemsExtracted = (items: MenuItem[]) => setMenuItems(items);
  const handleItemsAppended = (items: MenuItem[]) => setMenuItems((prev) => [...prev, ...items]);

  const handleItemToggle = (id: string) => {
    setMenuItems((prev) =>
      prev.map((i) => (i.id === id ? { ...i, selected: !i.selected } : i))
    );
  };

  const handleItemEdit = (id: string, field: keyof MenuItem, value: string | number) => {
    setMenuItems((prev) =>
      prev.map((i) => (i.id === id ? { ...i, [field]: value } : i))
    );
  };

  const handleItemDelete = (id: string) => {
    setMenuItems((prev) => prev.filter((i) => i.id !== id));
  };

  const handleImageGenerated = (id: string, b64: string | null, imageUrl: string | null, error?: string) => {
    setMenuItems((prev) =>
      prev.map((i) =>
        i.id === id
          ? { ...i, imageBase64: b64 || undefined, imageUrl: imageUrl || undefined, imageGenerating: false, imageError: error }
          : i
      )
    );
  };

  const progressPercent = ((step - 1) / (STEPS.length - 1)) * 100;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] flex flex-col p-0">
        {/* Header */}
        <DialogHeader className="px-6 pt-6 pb-4 border-b shrink-0">
          <DialogTitle className="flex items-center gap-2 text-xl">
            <Wand2 className="h-6 w-6 text-primary" />
            Création rapide avec IA
          </DialogTitle>
          <DialogDescription>
            Créez un restaurant complet avec son menu en quelques minutes
          </DialogDescription>

          {/* Steps progress */}
          <div className="mt-3">
            <div className="flex items-center justify-between mb-2">
              {STEPS.map((s, idx) => {
                const Icon = s.icon;
                const isCompleted = step > s.id;
                const isCurrent = step === s.id;
                return (
                  <div key={s.id} className="flex items-center">
                    <div
                      className={`flex items-center justify-center w-8 h-8 rounded-full border-2 transition-all ${
                        isCompleted
                          ? "bg-green-500 border-green-500 text-white"
                          : isCurrent
                          ? "bg-[#fb575d] border-[#fb575d] text-white"
                          : "bg-white border-gray-300 text-gray-400"
                      }`}
                    >
                      {isCompleted ? (
                        <Check className="h-4 w-4" />
                      ) : (
                        <Icon className="h-4 w-4" />
                      )}
                    </div>
                    {idx < STEPS.length - 1 && (
                      <div
                        className={`flex-1 h-0.5 mx-2 w-12 ${
                          step > s.id ? "bg-green-500" : "bg-gray-200"
                        }`}
                      />
                    )}
                  </div>
                );
              })}
            </div>
            <div className="flex justify-between text-xs text-gray-400 px-1">
              {STEPS.map((s) => (
                <span
                  key={s.id}
                  className={`w-8 text-center ${step === s.id ? "text-primary font-medium" : ""}`}
                >
                  {s.label}
                </span>
              ))}
            </div>
          </div>
        </DialogHeader>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-6 py-4">
          {step === 1 && (
            <StepSnackInfo
              data={snackInfo}
              onChange={(d) => setSnackInfo((prev) => ({ ...prev, ...d }))}
            />
          )}
          {step === 2 && (
            <StepOwnerInfo
              data={ownerInfo}
              onChange={(d) => setOwnerInfo((prev) => ({ ...prev, ...d }))}
            />
          )}
          {step === 3 && (
            <StepMenuAnalysis
              menuItems={menuItems}
              onItemsExtracted={handleItemsExtracted}
              onItemsAppended={handleItemsAppended}
              onItemToggle={handleItemToggle}
              onItemEdit={handleItemEdit}
              onItemDelete={handleItemDelete}
            />
          )}
          {step === 4 && (
            <StepGenerateImages
              menuItems={menuItems}
              onImageGenerated={handleImageGenerated}
            />
          )}
          {step === 5 && (
            <StepConfirm
              snackInfo={snackInfo}
              ownerInfo={ownerInfo}
              menuItems={menuItems}
            />
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t flex items-center justify-between shrink-0 bg-gray-50">
          <Button
            type="button"
            variant="outline"
            onClick={() => (step > 1 ? setStep(step - 1) : onOpenChange(false))}
            disabled={createSnackWithMenu.isPending}
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            {step > 1 ? "Retour" : "Annuler"}
          </Button>

          <span className="text-sm text-gray-400">
            Étape {step}/{STEPS.length}
          </span>

          {step < STEPS.length ? (
            <Button
              type="button"
              onClick={() => setStep(step + 1)}
              disabled={!canGoNext()}
              
            >
              Suivant
              <ArrowRight className="h-4 w-4 ml-2" />
            </Button>
          ) : (
            <Button
              type="button"
              onClick={handleFinish}
              disabled={createSnackWithMenu.isPending || !snackInfo.name || !snackInfo.slug}
              className="bg-green-600 hover:bg-green-700"
            >
              {createSnackWithMenu.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Création en cours...
                </>
              ) : (
                <>
                  <Check className="h-4 w-4 mr-2" />
                  Créer le restaurant
                </>
              )}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
