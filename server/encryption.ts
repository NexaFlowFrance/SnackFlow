import crypto from "crypto";

/**
 * ============================================================================
 * Service de chiffrement avec rotation de clé maître
 * ============================================================================
 * 
 * FORMAT CHIFFRÉ: v<version>:salt:iv:tag:encrypted (tout en base64)
 * 
 * La version permet de:
 * - Chiffrer avec la clé courante (ENCRYPTION_KEY)
 * - Déchiffrer avec l'ancienne clé (ENCRYPTION_KEY_PREVIOUS) si la courante échoue
 * - Re-chiffrer les données avec la nouvelle clé (rotation)
 * 
 * ROTATION DE CLÉ:
 * 1. Générer une nouvelle clé: node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
 * 2. Dans .env: copier ENCRYPTION_KEY → ENCRYPTION_KEY_PREVIOUS
 * 3. Dans .env: mettre la nouvelle clé dans ENCRYPTION_KEY
 * 4. Incrémenter ENCRYPTION_KEY_VERSION (ex: 1 → 2)
 * 5. Lancer: ./rotate-encryption-keys.sh
 * 6. Une fois la migration réussie, supprimer ENCRYPTION_KEY_PREVIOUS
 */

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 16;
const SALT_LENGTH = 64;
const TAG_LENGTH = 16;
const KEY_LENGTH = 32;
const CURRENT_VERSION = parseInt(process.env.ENCRYPTION_KEY_VERSION || "1", 10);

// ============================================================================
// GESTION DES CLÉS MAÎTRES
// ============================================================================

function getEncryptionKey(): string {
  const key = process.env.ENCRYPTION_KEY;
  
  if (!key) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("FATAL: ENCRYPTION_KEY not set in production!");
    }
    console.warn("ENCRYPTION_KEY not set in .env - using default (INSECURE!)");
    return "default-insecure-key-change-this-in-production-now!!";
  }
  
  if (key.length < 32) {
    throw new Error("ENCRYPTION_KEY must be at least 32 characters long");
  }
  
  return key;
}

function getPreviousEncryptionKey(): string | null {
  return process.env.ENCRYPTION_KEY_PREVIOUS || null;
}

function deriveKey(salt: Buffer, masterKey?: string): Buffer {
  const key = masterKey || getEncryptionKey();
  return crypto.pbkdf2Sync(key, salt, 100000, KEY_LENGTH, "sha256");
}

// ============================================================================
// FORMAT v2 (avec version): v<N>:salt:iv:tag:encrypted
// FORMAT v1 (legacy):       salt:iv:tag:encrypted
// ============================================================================

function parseEncryptedData(data: string): { version: number; salt: string; iv: string; tag: string; encrypted: string } {
  const parts = data.split(":");
  
  // Format v2: v1:salt:iv:tag:encrypted (5 parts)
  if (parts.length === 5 && parts[0].startsWith("v")) {
    return {
      version: parseInt(parts[0].substring(1), 10),
      salt: parts[1],
      iv: parts[2],
      tag: parts[3],
      encrypted: parts[4],
    };
  }
  
  // Format legacy: salt:iv:tag:encrypted (4 parts)
  if (parts.length === 4) {
    return {
      version: 1,
      salt: parts[0],
      iv: parts[1],
      tag: parts[2],
      encrypted: parts[3],
    };
  }
  
  throw new Error("Invalid encrypted data format");
}

// ============================================================================
// CHIFFREMENT
// ============================================================================

/**
 * Chiffre une chaîne de caractères
 * Retourne: v<version>:salt:iv:tag:encrypted (en base64)
 */
export function encrypt(text: string): string {
  if (!text) return "";
  
  try {
    const salt = crypto.randomBytes(SALT_LENGTH);
    const iv = crypto.randomBytes(IV_LENGTH);
    const key = deriveKey(salt);
    
    const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
    let encrypted = cipher.update(text, "utf8", "base64");
    encrypted += cipher.final("base64");
    const tag = cipher.getAuthTag();
    
    return [
      `v${CURRENT_VERSION}`,
      salt.toString("base64"),
      iv.toString("base64"),
      tag.toString("base64"),
      encrypted,
    ].join(":");
  } catch (error) {
    throw new Error("Failed to encrypt data");
  }
}

/**
 * Déchiffre une chaîne de caractères.
 * Essaie d'abord avec la clé courante, puis avec la clé précédente si disponible.
 */
export function decrypt(encryptedData: string): string {
  if (!encryptedData) return "";
  
  const parsed = parseEncryptedData(encryptedData);
  
  // Essai 1: clé courante
  try {
    return decryptWithKey(parsed, getEncryptionKey());
  } catch {
    // Essai 2: clé précédente (si rotation en cours)
    const previousKey = getPreviousEncryptionKey();
    if (previousKey) {
      try {
        return decryptWithKey(parsed, previousKey);
      } catch {
        throw new Error("Failed to decrypt data with current and previous keys");
      }
    }
    throw new Error("Failed to decrypt data");
  }
}

function decryptWithKey(parsed: { salt: string; iv: string; tag: string; encrypted: string }, masterKey: string): string {
  const salt = Buffer.from(parsed.salt, "base64");
  const iv = Buffer.from(parsed.iv, "base64");
  const tag = Buffer.from(parsed.tag, "base64");
  const key = deriveKey(salt, masterKey);
  
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);
  
  let decrypted = decipher.update(parsed.encrypted, "base64", "utf8");
  decrypted += decipher.final("utf8");
  
  return decrypted;
}

/**
 * Re-chiffre des données avec la clé courante.
 * Utilisé lors de la rotation de clé.
 */
export function reEncrypt(encryptedData: string): string {
  const plaintext = decrypt(encryptedData);
  return encrypt(plaintext);
}

/**
 * Vérifie si des données sont chiffrées avec la version courante
 */
export function isCurrentVersion(encryptedData: string): boolean {
  if (!encryptedData) return true;
  try {
    const parsed = parseEncryptedData(encryptedData);
    return parsed.version === CURRENT_VERSION;
  } catch {
    return false;
  }
}

/**
 * Retourne la version de chiffrement d'une donnée
 */
export function getEncryptionVersion(encryptedData: string): number {
  if (!encryptedData) return 0;
  try {
    return parseEncryptedData(encryptedData).version;
  } catch {
    return 0;
  }
}

// ============================================================================
// UTILITAIRES
// ============================================================================

/**
 * Génère une clé de chiffrement sécurisée (pour ENCRYPTION_KEY)
 */
export function generateEncryptionKey(): string {
  return crypto.randomBytes(32).toString("base64");
}

/**
 * Hash un mot de passe (one-way)
 */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.pbkdf2Sync(password, salt, 100000, 64, "sha512").toString("hex");
  return `${salt}:${hash}`;
}

/**
 * Vérifie un mot de passe contre son hash
 */
export function verifyPassword(password: string, hashedPassword: string): boolean {
  const [salt, hash] = hashedPassword.split(":");
  const verifyHash = crypto.pbkdf2Sync(password, salt, 100000, 64, "sha512").toString("hex");
  return hash === verifyHash;
}

/**
 * Génère un HMAC SHA-256 pour la vérification de webhooks
 */
export function hmacSha256(data: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(data).digest("hex");
}

// ============================================================================
// TEST DE DÉMARRAGE (dev uniquement)
// ============================================================================

if (process.env.NODE_ENV !== "production") {
  try {
    const testData = "test-secret-data";
    const encrypted = encrypt(testData);
    const decrypted = decrypt(encrypted);
    
    if (decrypted !== testData) {
      console.error("Encryption test failed!");
    } else {
      console.log("Encryption service working (key version:", CURRENT_VERSION + ")");
    }
  } catch (error) {
    console.error("Encryption test error:", error);
  }
}
