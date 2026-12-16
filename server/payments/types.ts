/**
 * Paiement en ligne : contrat commun à tous les prestataires.
 *
 * Principe de sécurité : SnackFlow ne voit jamais de numéro de carte.
 * Le client est redirigé vers la page de paiement hébergée par le prestataire,
 * puis le serveur vérifie lui-même, auprès du prestataire, que le bon montant
 * a bien été payé avant de transmettre la commande en cuisine.
 *
 * Ajouter un prestataire = écrire un fichier dans ./providers qui respecte
 * l'interface PaymentProvider, puis l'enregistrer dans ./index.ts.
 */

export type PaymentProviderId = "stancer" | "stripe" | "mollie" | "payplug" | "sumup";

/** Identifiants saisis par le restaurateur dans ses réglages. */
export interface ProviderCredentials {
  /** Clé secrète (API key). Stockée chiffrée, jamais renvoyée au navigateur. */
  secretKey: string;
  /** Identifiant public quand le prestataire en demande un (clé publique, code marchand). */
  publicKey?: string | null;
}

export interface CheckoutRequest {
  /** Montant en centimes. */
  amount: number;
  /** Numéro de commande affiché au client (ex. JEDU0012). */
  orderNumber: string;
  /** Référence unique de la commande (max 36 caractères). */
  reference: string;
  /** Libellé affiché sur la page de paiement. */
  description: string;
  customerName: string;
  customerEmail?: string | null;
  /** Page où le client revient après avoir payé. */
  returnUrl: string;
  /** Page où le client revient s'il abandonne. */
  cancelUrl: string;
  /** URL appelée par le prestataire (webhook). Absente si le site n'est pas joignable publiquement. */
  notifyUrl?: string;
}

export interface CheckoutSession {
  /** Identifiant de la session de paiement chez le prestataire. */
  paymentId: string;
  /** Page de paiement vers laquelle rediriger le client. */
  redirectUrl: string;
}

export type CheckoutStatus = "pending" | "paid" | "failed" | "expired";

export interface CheckoutState {
  status: CheckoutStatus;
  /** Montant réellement payé, en centimes, quand le prestataire le communique. */
  amount?: number;
  /** Référence de transaction à utiliser pour un remboursement, si différente de paymentId. */
  paymentRef?: string;
}

export interface RefundRequest {
  paymentId: string;
  paymentRef?: string | null;
  /** Montant à rembourser, en centimes (toujours le total de la commande). */
  amount: number;
}

/** Description d'un champ de configuration, pour construire le formulaire des réglages. */
export interface CredentialField {
  label: string;
  placeholder: string;
  help: string;
}

export interface PaymentProvider {
  id: PaymentProviderId;
  /** Nom affiché au restaurateur. */
  label: string;
  /** Une phrase pour l'aider à choisir. */
  tagline: string;
  /** Où créer un compte / trouver ses clés. */
  website: string;
  secretKeyField: CredentialField;
  /** Présent seulement si le prestataire demande un identifiant public. */
  publicKeyField?: CredentialField;
  /** Montant minimum accepté, en centimes. */
  minAmount: number;

  /** Vérifie le format des identifiants. Retourne un message d'erreur, ou null si tout va bien. */
  validateCredentials(credentials: ProviderCredentials): string | null;
  /** Appelle le prestataire pour vérifier que les identifiants fonctionnent. Lève une erreur sinon. */
  testCredentials(credentials: ProviderCredentials): Promise<void>;
  createCheckout(credentials: ProviderCredentials, request: CheckoutRequest): Promise<CheckoutSession>;
  getCheckout(credentials: ProviderCredentials, paymentId: string): Promise<CheckoutState>;
  refund(credentials: ProviderCredentials, request: RefundRequest): Promise<void>;
}

/** Erreur renvoyée par un prestataire, avec un message sûr à afficher (jamais de clé dedans). */
export class PaymentProviderError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
  ) {
    super(message);
    this.name = "PaymentProviderError";
  }
}
