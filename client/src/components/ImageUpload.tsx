import { useRef } from "react";
import { ImagePlus, Loader2, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";

const MAX_SIZE = 5 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
type ImageType = (typeof TYPES)[number];

const readBase64 = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

/** Image envoyée au serveur dès qu'elle est choisie ; renvoie son adresse. */
export function ImageUpload({ imageUrl, onImageUrlChange, label = "Photo", fit = "cover" }: {
  imageUrl: string | null | undefined;
  onImageUrlChange: (url: string) => void;
  label?: string;
  fit?: "cover" | "contain";
}) {
  const input = useRef<HTMLInputElement>(null);
  const upload = trpc.products.uploadImage.useMutation({
    onSuccess: data => data.imageUrl && onImageUrlChange(data.imageUrl),
    onError: error => toast.error(error.message),
  });

  const pick = async (file: File | undefined) => {
    if (input.current) input.current.value = "";
    if (!file) return;
    if (!TYPES.includes(file.type as ImageType)) return void toast.error("Choisissez une image JPG, PNG ou WebP");
    if (file.size > MAX_SIZE) return void toast.error("Image trop lourde : 5 Mo maximum");
    try {
      upload.mutate({ base64Data: await readBase64(file), mimeType: file.type as ImageType });
    } catch {
      toast.error("Cette image n'a pas pu être lue");
    }
  };

  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <div className="flex items-center gap-4">
        <div className="flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-secondary text-muted-foreground">
          {upload.isPending
            ? <Loader2 className="size-5 animate-spin" />
            : imageUrl ? <img src={imageUrl} alt="" className={cn("size-full", fit === "cover" ? "object-cover" : "object-contain p-1")} /> : <ImagePlus className="size-6" />}
        </div>
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" disabled={upload.isPending} onClick={() => input.current?.click()}><Upload /> {imageUrl ? "Remplacer" : "Choisir une image"}</Button>
            {imageUrl && <Button type="button" variant="ghost" size="sm" disabled={upload.isPending} onClick={() => onImageUrlChange("")}><Trash2 /> Retirer</Button>}
          </div>
          <p className="text-xs text-muted-foreground">JPG, PNG ou WebP, 5 Mo maximum</p>
        </div>
      </div>
      <input ref={input} type="file" accept={TYPES.join(",")} aria-label={label} onChange={e => pick(e.target.files?.[0])} className="hidden" />
    </div>
  );
}
