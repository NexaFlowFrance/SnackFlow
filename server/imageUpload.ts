import { writeFile, mkdir } from "fs/promises";
import { existsSync } from "fs";
import path from "path";
import { randomUUID } from "crypto";
import { spawn } from "child_process";

/**
 * Convertit une image en WebP avec ImageMagick (commande `convert`).
 * Les images WebP sont bien plus légères pour les menus affichés sur mobile.
 */
function convertToWebp(buffer: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const proc = spawn("convert", ["-", "-quality", "80", "webp:-"]);
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    proc.stdout.on("data", (c: Buffer) => out.push(c));
    proc.stderr.on("data", (c: Buffer) => err.push(c));
    proc.on("error", reject);
    proc.on("close", (code) => {
      if (code === 0 && out.length) resolve(Buffer.concat(out));
      else reject(new Error(`convert webp failed (${code}): ${Buffer.concat(err).toString()}`));
    });
    proc.stdin.write(buffer);
    proc.stdin.end();
  });
}

// Validation stricte des types MIME autorisés
const ALLOWED_MIME_TYPES = ["image/jpeg", "image/png", "image/jpg", "image/webp"] as const;
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB en bytes (DALL-E 3 HD images can be 3-8MB)

// Magic bytes pour vérifier le type réel du fichier (protection contre falsification d'extension)
const MAGIC_BYTES: Record<string, number[]> = {
  "image/jpeg": [0xff, 0xd8, 0xff],
  "image/jpg": [0xff, 0xd8, 0xff],
  "image/png": [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  "image/webp": [0x52, 0x49, 0x46, 0x46], // RIFF header
};

/**
 * Valide les magic bytes d'un buffer pour détecter le vrai type de fichier
 * Protection contre les injections de fichiers malveillants avec extensions falsifiées
 */
function validateMagicBytes(buffer: Buffer, mimeType: string): boolean {
  const expectedBytes = MAGIC_BYTES[mimeType];
  if (!expectedBytes) return false;

  for (let i = 0; i < expectedBytes.length; i++) {
    if (buffer[i] !== expectedBytes[i]) {
      return false;
    }
  }
  return true;
}

/**
 * Valide qu'une image respecte tous les critères de sécurité
 */
export function validateImage(base64Data: string, mimeType: string): {
  valid: boolean;
  error?: string;
  buffer?: Buffer;
} {
  // 1. Vérifier que le type MIME est autorisé
  if (!ALLOWED_MIME_TYPES.includes(mimeType as any)) {
    return {
      valid: false,
      error: "Type de fichier non autorisé. Seuls les fichiers JPG, JPEG, PNG et WebP sont acceptés.",
    };
  }

  // 2. Décoder le base64
  let buffer: Buffer;
  try {
    buffer = Buffer.from(base64Data, "base64");
  } catch (error) {
    return {
      valid: false,
      error: "Format de données invalide.",
    };
  }

  // 3. Vérifier la taille du fichier
  if (buffer.length > MAX_FILE_SIZE) {
    const sizeMB = (buffer.length / (1024 * 1024)).toFixed(2);
    return {
      valid: false,
      error: `Fichier trop volumineux (${sizeMB}MB). La taille maximale est de 5MB.`,
    };
  }

  // 4. Vérifier les magic bytes pour confirmer le type réel du fichier
  if (!validateMagicBytes(buffer, mimeType)) {
    return {
      valid: false,
      error: "Le contenu du fichier ne correspond pas au type déclaré. Fichier potentiellement corrompu ou malveillant.",
    };
  }

  return {
    valid: true,
    buffer,
  };
}

/**
 * Sauvegarde une image validée sur le disque avec un nom unique
 * @returns Le chemin relatif de l'image (ex: /uploads/products/uuid.jpg)
 */
export async function saveImage(
  buffer: Buffer,
  mimeType: string,
  folder: "products" | "snacks" = "products"
): Promise<string> {
  // Générer un nom de fichier unique
  let extension = mimeType === "image/png"
    ? "png"
    : mimeType === "image/webp"
    ? "webp"
    : "jpg";

  // Conversion en WebP (si ImageMagick est disponible), sinon format d'origine
  if (extension !== "webp") {
    try {
      buffer = await convertToWebp(buffer);
      extension = "webp";
    } catch (error) {
      console.error("[imageUpload] Conversion webp échouée, sauvegarde au format original:", error);
    }
  }
  const filename = `${randomUUID()}.${extension}`;

  // Créer le dossier de destination s'il n'existe pas
  const uploadDir = path.join(process.cwd(), "uploads", folder);
  if (!existsSync(uploadDir)) {
    await mkdir(uploadDir, { recursive: true });
  }

  // Sauvegarder le fichier
  const filepath = path.join(uploadDir, filename);
  await writeFile(filepath, buffer);

  // Retourner le chemin relatif pour stockage en base de données
  return `/uploads/${folder}/${filename}`;
}

/**
 * Fonction principale pour uploader une image avec toutes les validations
 */
export async function uploadImage(
  base64Data: string,
  mimeType: string,
  folder: "products" | "snacks" = "products"
): Promise<{ success: boolean; imageUrl?: string; error?: string }> {
  // Validation complète
  const validation = validateImage(base64Data, mimeType);
  if (!validation.valid) {
    return {
      success: false,
      error: validation.error,
    };
  }

  try {
    // Sauvegarder l'image
    const imageUrl = await saveImage(validation.buffer!, mimeType, folder);
    return {
      success: true,
      imageUrl,
    };
  } catch (error) {
    console.error("Erreur lors de la sauvegarde de l'image:", error);
    return {
      success: false,
      error: "Erreur lors de la sauvegarde de l'image.",
    };
  }
}
