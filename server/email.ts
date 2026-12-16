/**
 * Emails de SnackFlow : un seul module pour tout envoyer.
 *
 * Transport : la configuration SMTP saisie par le restaurant dans ses réglages
 * si elle est active, sinon les variables SMTP_* du fichier .env.
 * Sans configuration, rien n'est envoyé (et rien ne plante).
 *
 * Sécurité : tout texte venant d'un client ou d'un restaurateur passe par
 * escapeHtml() avant d'être inséré dans un email.
 */

import nodemailer from "nodemailer";
import type { Transporter } from "nodemailer";
import type { Order, Snack } from "../drizzle/schema";
import { ENV } from "./_core/env";
import { signToken } from "./_core/sessionToken";
import * as db from "./db";
import { decrypt } from "./encryption";

// ---------------------------------------------------------------------------
// Outils
// ---------------------------------------------------------------------------

export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const euros = (cents: number) => `${(cents / 100).toFixed(2).replace(".", ",")} €`;

const formatDateTime = (date: Date) =>
  new Date(date).toLocaleString("fr-FR", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

/** Empêche l'injection d'en-têtes dans un nom d'expéditeur ou un sujet. */
const oneLine = (value: string) => value.replace(/[\r\n"<>]/g, " ").trim();

const safeColor = (color: string | null | undefined) => (color && /^#[0-9a-fA-F]{6}$/.test(color) ? color : "#fb575d");

// ---------------------------------------------------------------------------
// Transport
// ---------------------------------------------------------------------------

type Sender = { transporter: Transporter; from: string; replyTo?: string };

async function resolveSender(snackId?: number): Promise<Sender | null> {
  // 1. Réglages du restaurant
  if (snackId) {
    const config = await db.getEmailConfig(snackId);
    if (config?.isActive && config.smtpHost && config.smtpPort && config.smtpUser && config.smtpPassword) {
      try {
        return {
          transporter: nodemailer.createTransport({
            host: config.smtpHost,
            port: config.smtpPort,
            secure: config.smtpSecure ?? config.smtpPort === 465,
            auth: { user: config.smtpUser, pass: decrypt(config.smtpPassword) },
          }),
          from: `"${oneLine(config.fromName)}" <${config.fromEmail}>`,
          replyTo: config.replyToEmail || undefined,
        };
      } catch {
        console.error(`[Email] Mot de passe SMTP illisible pour le restaurant ${snackId} (ENCRYPTION_KEY modifiée ?)`);
      }
    }
  }

  // 2. Variables d'environnement
  const host = process.env.SMTP_HOST;
  const port = parseInt(process.env.SMTP_PORT || "587", 10);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASSWORD || process.env.SMTP_PASS;
  if (!host || !user || !pass) return null;

  const fromEmail = process.env.SMTP_FROM_EMAIL || user;
  return {
    transporter: nodemailer.createTransport({
      host,
      port,
      secure: process.env.SMTP_SECURE === "true" || port === 465,
      auth: { user, pass },
    }),
    from: `"${oneLine(process.env.SMTP_FROM_NAME || "SnackFlow")}" <${fromEmail}>`,
    replyTo: process.env.SMTP_REPLY_TO || undefined,
  };
}

/** Les emails peuvent-ils être envoyés pour ce restaurant ? */
export async function isEmailConfigured(snackId?: number): Promise<boolean> {
  return (await resolveSender(snackId)) !== null;
}

export type EmailMessage = { to: string; subject: string; html: string; replyTo?: string };

/** Envoie un email. Retourne false (sans lever d'erreur) si l'envoi est impossible. */
export async function sendEmail(message: EmailMessage, snackId?: number): Promise<boolean> {
  const sender = await resolveSender(snackId);
  if (!sender) return false;

  try {
    await sender.transporter.sendMail({
      from: sender.from,
      to: message.to,
      subject: oneLine(message.subject),
      html: message.html,
      text: message.html.replace(/<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(),
      replyTo: message.replyTo || sender.replyTo,
    });
    return true;
  } catch (error) {
    console.error("[Email] Envoi impossible :", (error as Error).message);
    return false;
  }
}

/** Envoie un email de test et remonte l'erreur exacte, pour l'écran de réglages. */
export async function sendTestEmail(snackId: number, to: string): Promise<{ success: boolean; error?: string }> {
  const sender = await resolveSender(snackId);
  if (!sender) return { success: false, error: "Aucune configuration email active" };
  try {
    await sender.transporter.sendMail({
      from: sender.from,
      to,
      subject: "SnackFlow : vos emails fonctionnent",
      html: layout({
        title: "Configuration réussie",
        color: "#16a34a",
        body: `<p>Cet email confirme que l'envoi fonctionne. Vos clients recevront leurs confirmations de commande.</p>`,
      }),
    });
    return { success: true };
  } catch (error) {
    return { success: false, error: (error as Error).message.slice(0, 300) };
  }
}

// ---------------------------------------------------------------------------
// Gabarit commun
// ---------------------------------------------------------------------------

function layout(options: { title: string; subtitle?: string; color: string; body: string; footer?: string }): string {
  return `<!DOCTYPE html>
<html lang="fr">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:20px;background:#f6f6f8;font-family:Arial,Helvetica,sans-serif;color:#222;line-height:1.5">
  <div style="max-width:560px;margin:0 auto;background:#fff;border-radius:12px;overflow:hidden;border:1px solid #e8e8ee">
    <div style="background:${options.color};color:#fff;padding:24px 28px">
      <h1 style="margin:0;font-size:22px">${options.title}</h1>
      ${options.subtitle ? `<p style="margin:6px 0 0;font-size:15px;opacity:.95">${options.subtitle}</p>` : ""}
    </div>
    <div style="padding:24px 28px;font-size:15px">${options.body}</div>
    <div style="padding:16px 28px;border-top:1px solid #eee;font-size:12px;color:#888">
      ${options.footer ?? "Cet email vous est envoyé suite à votre commande."}
    </div>
  </div>
</body>
</html>`;
}

function button(url: string, label: string, color: string): string {
  return `<p style="text-align:center;margin:24px 0 8px">
    <a href="${escapeHtml(url)}" style="display:inline-block;background:${color};color:#fff;text-decoration:none;padding:12px 28px;border-radius:8px;font-weight:bold">${escapeHtml(label)}</a>
  </p>`;
}

// ---------------------------------------------------------------------------
// Commandes
// ---------------------------------------------------------------------------

type OrderLine = { productName: string; quantity: number; subtotal: number; comment: string | null; supplements: string[] };

async function loadOrderLines(orderId: number): Promise<OrderLine[]> {
  const items = await db.getOrderItemsByOrderId(orderId);
  return Promise.all(
    items.map(async item => ({
      productName: item.productName,
      quantity: item.quantity,
      subtotal: item.subtotal,
      comment: item.comment,
      supplements: (await db.getOrderItemSupplementsByItemId(item.id)).map(s => s.name),
    })),
  );
}

function orderSummaryHtml(order: Order, lines: OrderLine[]): string {
  const rows = lines
    .map(
      line => `<tr>
        <td style="padding:8px 0;border-bottom:1px solid #f0f0f0">
          ${line.quantity} × ${escapeHtml(line.productName)}
          ${line.supplements.length ? `<br><span style="color:#777;font-size:13px">+ ${escapeHtml(line.supplements.join(", "))}</span>` : ""}
          ${line.comment ? `<br><span style="color:#777;font-size:13px">« ${escapeHtml(line.comment)} »</span>` : ""}
        </td>
        <td style="padding:8px 0;border-bottom:1px solid #f0f0f0;text-align:right;white-space:nowrap">${euros(line.subtotal)}</td>
      </tr>`,
    )
    .join("");
  const extra = [
    order.discountAmount > 0 ? `<tr><td style="padding:6px 0;color:#16a34a">Code promo</td><td style="text-align:right;color:#16a34a">- ${euros(order.discountAmount)}</td></tr>` : "",
    order.loyaltyDiscount > 0 ? `<tr><td style="padding:6px 0;color:#16a34a">Récompense fidélité</td><td style="text-align:right;color:#16a34a">- ${euros(order.loyaltyDiscount)}</td></tr>` : "",
    order.deliveryCost > 0 ? `<tr><td style="padding:6px 0">Livraison</td><td style="text-align:right">${euros(order.deliveryCost)}</td></tr>` : "",
  ].join("");
  const payment = order.paymentStatus === "paid" ? "Payée en ligne" : order.orderType === "delivery" ? "À régler à la livraison" : "À régler sur place";

  return `<table style="width:100%;border-collapse:collapse;margin:12px 0">
    ${rows}${extra}
    <tr><td style="padding:12px 0 0;font-weight:bold;font-size:17px">Total</td>
        <td style="padding:12px 0 0;font-weight:bold;font-size:17px;text-align:right">${euros(order.totalAmount)}</td></tr>
  </table>
  <p style="margin:4px 0;color:#555">${payment}</p>`;
}

const trackingUrl = (order: Order) => `${ENV.appUrl}/track/${encodeURIComponent(order.orderNumber)}`;

function whenAndWhere(order: Order, snack: Snack): string {
  const when = escapeHtml(formatDateTime(order.pickupTime));
  if (order.orderType === "delivery") {
    return `<p><strong>Livraison prévue :</strong> ${when}<br><strong>Adresse :</strong> ${escapeHtml(order.deliveryAddress)}</p>`;
  }
  return `<p><strong>Retrait :</strong> ${when}${snack.address ? `<br><strong>Adresse :</strong> ${escapeHtml(snack.address)}` : ""}</p>`;
}

/**
 * Une commande vient d'être passée : confirmation au client, alerte au restaurant.
 */
export async function sendOrderPlacedEmails(order: Order): Promise<void> {
  const snack = await db.getSnackById(order.snackId);
  if (!snack || !(await isEmailConfigured(snack.id))) return;

  const lines = await loadOrderLines(order.id);
  const color = safeColor(snack.themeColor);
  const summary = orderSummaryHtml(order, lines);

  if (order.customerEmail) {
    await sendEmail(
      {
        to: order.customerEmail,
        subject: `Commande ${order.orderNumber} bien reçue - ${snack.name}`,
        html: layout({
          title: "Commande bien reçue",
          subtitle: `N° ${escapeHtml(order.orderNumber)} · ${escapeHtml(snack.name)}`,
          color,
          body: `<p>Bonjour ${escapeHtml(order.customerName)},</p>
            <p>Votre commande a bien été transmise au restaurant, qui va la valider.</p>
            ${whenAndWhere(order, snack)}${summary}${button(trackingUrl(order), "Suivre ma commande", color)}`,
        }),
        replyTo: snack.email || undefined,
      },
      snack.id,
    );
  }

  if (snack.email) {
    await sendEmail(
      {
        to: snack.email,
        subject: `Nouvelle commande ${order.orderNumber} - ${euros(order.totalAmount)}`,
        html: layout({
          title: "Nouvelle commande",
          subtitle: `N° ${escapeHtml(order.orderNumber)}`,
          color,
          body: `<p><strong>Client :</strong> ${escapeHtml(order.customerName)}${order.customerPhone ? ` · ${escapeHtml(order.customerPhone)}` : ""}</p>
            ${whenAndWhere(order, snack)}
            ${order.notes ? `<p><strong>Note :</strong> ${escapeHtml(order.notes)}</p>` : ""}
            ${summary}${button(`${ENV.appUrl}/orders`, "Ouvrir le mur des commandes", color)}`,
          footer: "Notification automatique de SnackFlow.",
        }),
      },
      snack.id,
    );
  }
}

const STATUS_MESSAGES: Record<string, { title: string; color: string; text: string } | undefined> = {
  validated: { title: "Commande validée", color: "#16a34a", text: "Le restaurant a validé votre commande. Voici votre récapitulatif." },
  ready: { title: "Votre commande est prête", color: "#16a34a", text: "Vous pouvez venir la récupérer. Bon appétit !" },
  refused: { title: "Commande refusée", color: "#dc2626", text: "Le restaurant n'a pas pu accepter votre commande." },
};

/** Prévient le client d'un changement d'état (validation, prête, refus). */
export async function sendOrderStatusEmail(order: Order): Promise<void> {
  const message = STATUS_MESSAGES[order.status];
  if (!message || !order.customerEmail) return;

  const snack = await db.getSnackById(order.snackId);
  if (!snack || !(await isEmailConfigured(snack.id))) return;

  const refund =
    order.status === "refused" && ["refunded", "refunding"].includes(order.paymentStatus)
      ? `<p>Votre paiement en ligne est remboursé intégralement, sous quelques jours ouvrés selon votre banque.</p>`
      : "";
  const reason = order.status === "refused" && order.refusalReason ? `<p><strong>Motif :</strong> ${escapeHtml(order.refusalReason)}</p>` : "";
  const details = order.status === "validated" ? whenAndWhere(order, snack) + orderSummaryHtml(order, await loadOrderLines(order.id)) : "";

  await sendEmail(
    {
      to: order.customerEmail,
      subject: `${message.title} - Commande ${order.orderNumber}`,
      html: layout({
        title: message.title,
        subtitle: `N° ${escapeHtml(order.orderNumber)} · ${escapeHtml(snack.name)}`,
        color: message.color,
        body: `<p>Bonjour ${escapeHtml(order.customerName)},</p><p>${message.text}</p>${reason}${refund}${details}
          ${order.status === "refused" ? "" : button(trackingUrl(order), "Suivre ma commande", message.color)}`,
      }),
      replyTo: snack.email || undefined,
    },
    snack.id,
  );
}

// ---------------------------------------------------------------------------
// RGPD et marketing
// ---------------------------------------------------------------------------

/** Lien de désinscription signé : impossible de désinscrire quelqu'un d'autre. */
export function unsubscribeUrl(snackId: number, email: string): string {
  const token = signToken("unsubscribe", { snackId, email: email.toLowerCase() }, 400 * 24 * 60 * 60 * 1000);
  return `${ENV.appUrl}/unsubscribe?t=${encodeURIComponent(token)}`;
}

/** Envoie au client le lien qui prouve qu'il est bien le propriétaire de l'adresse. */
export async function sendPersonalDataLinkEmail(snack: Snack, email: string): Promise<boolean> {
  const token = signToken("personal-data", { snackId: snack.id, email: email.toLowerCase() }, 30 * 60 * 1000);
  const color = safeColor(snack.themeColor);
  return sendEmail(
    {
      to: email,
      subject: `Vos données personnelles - ${snack.name}`,
      html: layout({
        title: "Vos données personnelles",
        subtitle: escapeHtml(snack.name),
        color,
        body: `<p>Vous avez demandé à consulter ou supprimer les données liées à cette adresse email.</p>
          <p>Ce lien est valable 30 minutes :</p>
          ${button(`${ENV.appUrl}/mes-donnees?t=${encodeURIComponent(token)}`, "Accéder à mes données", color)}
          <p style="color:#777;font-size:13px">Si vous n'êtes pas à l'origine de cette demande, ignorez simplement cet email.</p>`,
        footer: "Email envoyé à votre demande, conformément au RGPD.",
      }),
    },
    snack.id,
  );
}

/**
 * Envoie un message à des clients du restaurant.
 * Chaque email contient un lien de désinscription, et les clients désinscrits sont ignorés.
 */
export async function sendCampaign(options: {
  snack: Snack;
  recipients: string[];
  subject: string;
  message: string;
  promoCode?: { code: string; description?: string | null };
}): Promise<{ sent: number; failed: number; skipped: number }> {
  const { snack, recipients, subject, message, promoCode } = options;
  const color = safeColor(snack.themeColor);
  const paragraphs = message
    .split("\n")
    .map(line => `<p style="margin:10px 0">${escapeHtml(line)}</p>`)
    .join("");
  const promo = promoCode
    ? `<div style="border:2px dashed ${color};border-radius:8px;padding:18px;text-align:center;margin:20px 0">
        <div style="font-size:12px;color:#777;text-transform:uppercase;letter-spacing:1px">Votre code promo</div>
        <div style="font-size:28px;font-weight:bold;color:${color};letter-spacing:2px">${escapeHtml(promoCode.code)}</div>
        ${promoCode.description ? `<div style="font-size:14px;color:#555">${escapeHtml(promoCode.description)}</div>` : ""}
      </div>`
    : "";
  const orderUrl = db.isStandaloneMode() ? ENV.appUrl : `${ENV.appUrl}/${snack.slug}`;

  let sent = 0;
  let failed = 0;
  let skipped = 0;
  for (const email of recipients) {
    if (await db.hasOptedOut(snack.id, email)) {
      skipped++;
      continue;
    }
    const ok = await sendEmail(
      {
        to: email,
        subject,
        html: layout({
          title: escapeHtml(snack.name),
          color,
          body: `${paragraphs}${promo}${button(orderUrl, "Commander", color)}`,
          footer: `Vous recevez cet email car vous avez déjà commandé chez ${escapeHtml(snack.name)}.
            <a href="${escapeHtml(unsubscribeUrl(snack.id, email))}" style="color:#888">Se désinscrire</a>`,
        }),
        replyTo: snack.email || undefined,
      },
      snack.id,
    );
    if (ok) sent++;
    else failed++;
    // Petite pause pour ménager le serveur SMTP
    await new Promise(resolve => setTimeout(resolve, 150));
  }
  return { sent, failed, skipped };
}
