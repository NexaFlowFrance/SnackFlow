import { authenticator } from "otplib";

/**
 * Double authentification par application (Google Authenticator, Authy, 1Password…).
 * Codes à 6 chiffres renouvelés toutes les 30 secondes (TOTP, RFC 6238).
 */

// On accepte le code précédent et le suivant, pour tolérer un léger décalage d'horloge
authenticator.options = { window: 1 };

export function generateTotpSecret(accountEmail: string): { secret: string; otpauthUrl: string } {
  const secret = authenticator.generateSecret();
  return { secret, otpauthUrl: authenticator.keyuri(accountEmail, "SnackFlow", secret) };
}

export function verifyTotpCode(secret: string, code: string): boolean {
  try {
    return authenticator.verify({ token: code.replace(/\s/g, ""), secret });
  } catch {
    return false;
  }
}
