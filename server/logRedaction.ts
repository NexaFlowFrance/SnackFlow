/**
 * ============================================================================
 * Log Redaction — Protection contre l'exfiltration via logs
 * ============================================================================
 *
 * Remplace les champs sensibles par [REDACTED] dans tous les logs.
 * Intercepte console.log/warn/error/info en production.
 *
 * Protège contre:
 * - console.log(req.body) qui fuiterait des données carte
 * - JSON.stringify d'objets contenant des clés API
 * - Dump accidentel d'une clé de paiement, d'un mot de passe, d'un jeton
 */

// Patterns à redacter (insensible à la casse)
const SENSITIVE_KEYS = new Set([
  "paymentsecretkey",
  "secretkey",
  "secret_key",
  "password",
  "passwd",
  "cardnumber",
  "card_number",
  "cvc",
  "cvv",
  "encryptionkey",
  "encryption_key",
  "jwt_secret",
  "apikey",
  "api_key",
  "token",
  "authorization",
  "cookie",
  "smtp_password",
  "smtppassword",
  "newpassword",
  "currentpassword",
  "twofactorsecret",
  "openai_api_key",
]);

// Clés des prestataires de paiement (Stancer, Stripe, PayPlug, Mollie, SumUp) et d'OpenAI
const STANCER_KEY_PATTERN = /\b(stest_|sprod_|sk_live_|sk_test_|rk_live_|rk_test_|live_|test_|sup_sk_|sk-)[A-Za-z0-9_-]{10,}\b/g;

// Regex pour détecter les numéros de carte (16 chiffres avec espaces optionnels)
const CARD_NUMBER_PATTERN = /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g;

// Regex pour détecter les tokens JWT
const JWT_PATTERN = /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g;

/**
 * Redacte les valeurs sensibles d'un objet (récursif, profondeur limitée)
 */
function redactObject(obj: any, depth: number = 0): any {
  if (depth > 5) return "[DEEP_OBJECT]";
  if (obj === null || obj === undefined) return obj;

  if (typeof obj === "string") {
    return redactString(obj);
  }

  if (Array.isArray(obj)) {
    return obj.map(item => redactObject(item, depth + 1));
  }

  if (typeof obj === "object") {
    const redacted: any = {};
    for (const [key, value] of Object.entries(obj)) {
      if (SENSITIVE_KEYS.has(key.toLowerCase().replace(/[-_]/g, ""))) {
        redacted[key] = "[REDACTED]";
      } else if (typeof value === "string" && SENSITIVE_KEYS.has(key.toLowerCase().replace(/[-_\s]/g, ""))) {
        redacted[key] = "[REDACTED]";
      } else {
        redacted[key] = redactObject(value, depth + 1);
      }
    }
    return redacted;
  }

  return obj;
}

/**
 * Redacte les patterns sensibles dans une string
 */
function redactString(str: string): string {
  return str
    .replace(STANCER_KEY_PATTERN, "[REDACTED_KEY]")
    .replace(CARD_NUMBER_PATTERN, "[REDACTED_CARD]")
    .replace(JWT_PATTERN, "[REDACTED_JWT]");
}

/**
 * Redacte un argument de console (string, objet, ou autre)
 */
function redactArg(arg: any): any {
  if (typeof arg === "string") {
    return redactString(arg);
  }
  if (typeof arg === "object" && arg !== null) {
    try {
      return redactObject(arg);
    } catch {
      return "[REDACT_ERROR]";
    }
  }
  return arg;
}

/**
 * Active la redaction automatique des logs en production.
 * Intercepte console.log, console.warn, console.error, console.info.
 *
 * Appeler UNE SEULE FOIS au démarrage du serveur.
 */
export function installLogRedaction(): void {
  if (process.env.NODE_ENV !== "production") {
    console.log("Log redaction: mode développement — redaction désactivée");
    return;
  }

  const originalLog = console.log;
  const originalWarn = console.warn;
  const originalError = console.error;
  const originalInfo = console.info;

  console.log = (...args: any[]) => originalLog(...args.map(redactArg));
  console.warn = (...args: any[]) => originalWarn(...args.map(redactArg));
  console.error = (...args: any[]) => originalError(...args.map(redactArg));
  console.info = (...args: any[]) => originalInfo(...args.map(redactArg));

  originalLog("Log redaction active — sensitive data will be redacted");
}

/**
 * Middleware Express pour redacter req.body dans les logs en cas d'erreur.
 * Remplace le body original par une version redactée pour les error handlers.
 */
export function logRedactionMiddleware() {
  return (req: any, _res: any, next: any) => {
    // Stocker une version redactée pour le debug
    if (req.body && typeof req.body === "object") {
      req._redactedBody = redactObject(req.body);
    }
    next();
  };
}

// Export pour tests
export { redactObject, redactString };
