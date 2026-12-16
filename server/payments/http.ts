import { PaymentProviderError } from "./types";

const TIMEOUT_MS = 15_000;

type HttpOptions = {
  method?: "GET" | "POST";
  headers: Record<string, string>;
  /** Corps JSON (objet) ou formulaire (URLSearchParams). */
  body?: Record<string, unknown> | URLSearchParams;
};

/**
 * Appel HTTP vers l'API d'un prestataire de paiement.
 * - délai maximum de 15 secondes ;
 * - les erreurs ne contiennent jamais les en-têtes (donc jamais la clé secrète).
 */
export async function providerRequest<T = any>(provider: string, url: string, options: HttpOptions): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json", ...options.headers };
  let body: string | undefined;

  if (options.body instanceof URLSearchParams) {
    headers["Content-Type"] = "application/x-www-form-urlencoded";
    body = options.body.toString();
  } else if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.body);
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method ?? (body === undefined ? "GET" : "POST"),
      headers,
      body,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "TimeoutError";
    throw new PaymentProviderError(
      timedOut ? `${provider} ne répond pas (délai dépassé)` : `Impossible de joindre ${provider}`,
    );
  }

  const text = await response.text();
  let data: any = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    throw new PaymentProviderError(describeError(provider, response.status, data), response.status);
  }
  return data as T;
}

/** Construit un message lisible à partir de la réponse d'erreur du prestataire. */
function describeError(provider: string, status: number, data: any): string {
  if (status === 401 || status === 403) {
    return `${provider} a refusé la clé : vérifiez vos identifiants`;
  }
  const detail =
    data?.error?.message ?? // Stripe, Stancer
    data?.detail ?? // Mollie
    data?.message ?? // PayPlug, SumUp
    data?.error_message ??
    (typeof data?.error === "string" ? data.error : null);
  const safe = typeof detail === "string" ? detail.slice(0, 200) : null;
  return safe ? `${provider} : ${safe}` : `${provider} a renvoyé une erreur (${status})`;
}

/** En-tête HTTP Basic avec la clé comme identifiant et un mot de passe vide. */
export function basicAuth(secretKey: string): string {
  return `Basic ${Buffer.from(`${secretKey}:`).toString("base64")}`;
}

/** Tronque un texte à la longueur maximale acceptée par un prestataire. */
export function clip(value: string, max: number): string {
  return value.length > max ? value.slice(0, max) : value;
}

/** Centimes → montant décimal sous forme de texte ("12.50"). */
export function centsToDecimalString(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** Montant décimal (nombre ou texte) → centimes, sans erreur d'arrondi. */
export function decimalToCents(value: number | string): number {
  return Math.round(Number(value) * 100);
}

/** Sépare « Prénom Nom » pour les prestataires qui demandent les deux. */
export function splitName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/);
  const firstName = parts[0] || "Client";
  const lastName = parts.slice(1).join(" ") || firstName;
  return { firstName, lastName };
}
