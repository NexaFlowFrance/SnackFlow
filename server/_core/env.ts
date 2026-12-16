/**
 * Configuration lue dans les variables d'environnement (fichier .env).
 * Les valeurs sont lues au moment de leur utilisation.
 */
export const ENV = {
  get isProduction() {
    return process.env.NODE_ENV === "production";
  },
  /** Adresse publique du site, sans barre oblique finale (liens des emails, retours de paiement). */
  get appUrl() {
    return (process.env.APP_URL || "http://localhost:3000").trim().replace(/\/+$/, "");
  },
  /** Compte administrateur créé au premier démarrage. */
  get masterAdminEmail() {
    return (process.env.MASTER_ADMIN_EMAIL ?? "admin@snackflow.local").trim().toLowerCase();
  },
  /** Assistant IA (photos de menu, images de produits) : optionnel. */
  get openAiApiKey() {
    return process.env.OPENAI_API_KEY ?? "";
  },
  /** Anonymisation RGPD des commandes anciennes, en mois (0 = jamais). */
  get dataRetentionMonths() {
    const months = parseInt(process.env.DATA_RETENTION_MONTHS ?? "36", 10);
    return Number.isFinite(months) && months >= 0 ? months : 36;
  },
};
