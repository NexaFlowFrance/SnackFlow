/**
 * Préparation de la base de données au démarrage.
 *
 * - Base vide : le schéma complet (database/schema.sql) est créé automatiquement.
 * - Base existante : les migrations ci-dessous sont appliquées une seule fois,
 *   dans l'ordre. Mettre SnackFlow à jour ne demande donc aucune manipulation.
 *
 * Pour faire évoluer le schéma : modifier drizzle/schema.ts, ajouter une
 * migration à la fin de la liste, et régénérer database/schema.sql.
 */

import fs from "fs";
import path from "path";
import pg from "pg";

type Migration = { id: string; sql: string };

const MIGRATIONS: Migration[] = [
  {
    // Paiement multi-prestataires, suivi du paiement des commandes, refus automatique réglable
    id: "001_paiement_multi_prestataires",
    sql: `
      ALTER TABLE snacks ADD COLUMN IF NOT EXISTS "paymentProvider" text DEFAULT 'none' NOT NULL;
      ALTER TABLE snacks ADD COLUMN IF NOT EXISTS "paymentMode" text DEFAULT 'onsite' NOT NULL;
      ALTER TABLE snacks ADD COLUMN IF NOT EXISTS "paymentSecretKey" text;
      ALTER TABLE snacks ADD COLUMN IF NOT EXISTS "paymentPublicKey" text;
      ALTER TABLE snacks ADD COLUMN IF NOT EXISTS "autoRefuseMinutes" integer DEFAULT 10 NOT NULL;

      ALTER TABLE orders ADD COLUMN IF NOT EXISTS "paymentProvider" text;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS "paymentStatus" text DEFAULT 'none' NOT NULL;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS "paymentRef" text;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS "paymentUrl" text;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS "promoCodeId" integer;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS "discountAmount" integer DEFAULT 0 NOT NULL;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS "loyaltyRewardId" integer;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS "loyaltyPointsSpent" integer DEFAULT 0 NOT NULL;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS "loyaltyDiscount" integer DEFAULT 0 NOT NULL;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS "isManual" boolean DEFAULT false NOT NULL;
      CREATE INDEX IF NOT EXISTS "orders_snackId_pickupTime_idx" ON orders ("snackId", "pickupTime");

      -- Reprise de la configuration Stancer des installations antérieures
      DO $$
      BEGIN
        IF EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_schema = 'public' AND table_name = 'snacks' AND column_name = 'stancerEnabled') THEN
          UPDATE snacks
             SET "paymentProvider" = 'stancer',
                 "paymentSecretKey" = "stancerSecretKey",
                 "paymentPublicKey" = "stancerPublicKey",
                 "paymentMode" = CASE WHEN "requiresPayment" THEN 'online' ELSE 'onsite' END
           WHERE "stancerEnabled" = true AND "stancerSecretKey" IS NOT NULL AND "paymentProvider" = 'none';

          UPDATE orders
             SET "paymentStatus" = 'paid', "paymentProvider" = 'stancer'
           WHERE "paymentId" IS NOT NULL AND "paymentStatus" = 'none';
        END IF;
      END $$;
    `,
  },
];

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

function findSchemaFile(): string | null {
  const candidates = [
    path.resolve(process.cwd(), "database", "schema.sql"),
    path.resolve(import.meta.dirname, "..", "database", "schema.sql"),
    path.resolve(import.meta.dirname, "..", "..", "database", "schema.sql"),
  ];
  return candidates.find(candidate => fs.existsSync(candidate)) ?? null;
}

/** Attend que PostgreSQL réponde (il démarre parfois quelques secondes après l'application). */
async function connectWithRetry(connectionString: string): Promise<pg.Client> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= 30; attempt++) {
    const client = new pg.Client({ connectionString, options: "-c timezone=UTC" });
    try {
      await client.connect();
      return client;
    } catch (error) {
      lastError = error;
      await client.end().catch(() => {});
      if (attempt === 1) console.log("[Database] En attente de PostgreSQL…");
      await sleep(2000);
    }
  }
  throw new Error(`Base de données injoignable : ${(lastError as Error)?.message ?? lastError}`);
}

/** Crée le schéma si la base est vide, puis applique les migrations manquantes. */
export async function prepareDatabase(): Promise<void> {
  const connectionString =
    process.env.DATABASE_URL || "postgresql://snackflow:snackflow@localhost:5432/snackflow";

  // 1. Base vide : création du schéma complet (connexion dédiée, fermée ensuite)
  let client = await connectWithRetry(connectionString);
  try {
    const { rows } = await client.query(`SELECT to_regclass('public.users') IS NOT NULL AS ready`);
    if (!rows[0].ready) {
      const schemaFile = findSchemaFile();
      if (!schemaFile) throw new Error("database/schema.sql introuvable : impossible de créer les tables");
      console.log("[Database] Base vide : création des tables…");
      await client.query(fs.readFileSync(schemaFile, "utf8"));
      // Le fichier de schéma vide le « search_path » de la connexion : on le rétablit
      await client.query(`SET search_path TO public`);
      // Le schéma livré contient déjà tout : les migrations sont notées comme appliquées
      await client.query(`CREATE TABLE IF NOT EXISTS public.schema_migrations (id text PRIMARY KEY, "appliedAt" timestamp DEFAULT now() NOT NULL)`);
      for (const migration of MIGRATIONS) {
        await client.query(`INSERT INTO public.schema_migrations (id) VALUES ($1) ON CONFLICT DO NOTHING`, [migration.id]);
      }
      console.log("[Database] Tables créées");
    }
  } finally {
    await client.end().catch(() => {});
  }

  // 2. Migrations manquantes
  client = await connectWithRetry(connectionString);
  try {
    await client.query(`CREATE TABLE IF NOT EXISTS public.schema_migrations (id text PRIMARY KEY, "appliedAt" timestamp DEFAULT now() NOT NULL)`);
    const applied = new Set((await client.query(`SELECT id FROM public.schema_migrations`)).rows.map(r => r.id as string));

    for (const migration of MIGRATIONS) {
      if (applied.has(migration.id)) continue;
      console.log(`[Database] Mise à jour ${migration.id}…`);
      await client.query("BEGIN");
      try {
        await client.query(migration.sql);
        await client.query(`INSERT INTO public.schema_migrations (id) VALUES ($1)`, [migration.id]);
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK");
        throw new Error(`Migration ${migration.id} en échec : ${(error as Error).message}`);
      }
    }
  } finally {
    await client.end().catch(() => {});
  }
}
