/**
 * Tâches de fond du serveur.
 *
 * Chaque minute :
 *   - rattrapage des paiements en ligne dont le retour navigateur n'est jamais arrivé ;
 *   - refus automatique des commandes que le restaurant n'a pas validées à temps
 *     (délai réglable par restaurant), avec remboursement si elles étaient payées.
 * Chaque nuit :
 *   - anonymisation RGPD des commandes anciennes.
 */

import { ENV } from "./_core/env";
import * as db from "./db";
import { sendOrderStatusEmail } from "./email";
import { reconcilePayments, refundOrder } from "./payments";

const MINUTE = 60_000;

async function autoRefuseStaleOrders(): Promise<void> {
  for (const stale of await db.getPendingOrdersToAutoRefuse()) {
    const refused = await db.refusePendingOrder(
      stale.id,
      "Le restaurant n'a pas pu valider votre commande à temps",
    );
    if (!refused) continue; // validée entre-temps

    const refund = await refundOrder(refused);
    console.log(
      `[Tâches] Commande ${refused.orderNumber} refusée automatiquement` +
        (refund === "refunded" ? " et remboursée" : refund === "refund_failed" ? " (REMBOURSEMENT À FAIRE À LA MAIN)" : ""),
    );
    const fresh = await db.getOrderById(refused.id);
    if (fresh) await sendOrderStatusEmail(fresh).catch(() => {});
  }
}

async function nightlyMaintenance(): Promise<void> {
  const anonymized = await db.anonymizeOldOrders(ENV.dataRetentionMonths);
  if (anonymized > 0) console.log(`[Tâches] ${anonymized} commande(s) ancienne(s) anonymisée(s) (RGPD)`);
}

/** Exécute une tâche sans jamais laisser une erreur arrêter le serveur. */
function guarded(name: string, task: () => Promise<void>): () => void {
  let running = false;
  return () => {
    if (running) return; // la précédente exécution n'est pas terminée
    running = true;
    task()
      .catch(error => console.error(`[Tâches] ${name} en erreur :`, (error as Error).message))
      .finally(() => {
        running = false;
      });
  };
}

export function startBackgroundTasks(): () => void {
  const everyMinute = guarded("Suivi des commandes", async () => {
    await reconcilePayments();
    await autoRefuseStaleOrders();
  });
  const nightly = guarded("Maintenance", nightlyMaintenance);

  let lastNightlyDay = -1;
  const timer = setInterval(() => {
    everyMinute();
    const now = new Date();
    if (now.getHours() === 4 && now.getDate() !== lastNightlyDay) {
      lastNightlyDay = now.getDate();
      nightly();
    }
  }, MINUTE);
  timer.unref();

  return () => clearInterval(timer);
}
