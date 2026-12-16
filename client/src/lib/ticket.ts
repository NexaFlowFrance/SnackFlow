import { euro, shortDateTime } from "./format";
import type { RouterOutputs } from "./trpc";

type Order = RouterOutputs["orders"]["getById"];
type Restaurant = RouterOutputs["snacks"]["current"];

const STYLE = `
  @page { size: 80mm auto; margin: 2mm; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { width: 76mm; margin: 0 auto; padding: 2mm 2mm 10mm; color: #000; font: 12px "Courier New", Consolas, monospace; }
  .center { text-align: center; }
  .name { font-size: 16px; font-weight: bold; }
  .small { font-size: 10px; }
  .number { font-size: 22px; font-weight: bold; letter-spacing: 2px; }
  .type { display: inline-block; margin-top: 4px; padding: 2px 8px; border: 2px solid #000; font-size: 14px; font-weight: bold; }
  .delivery { background: #000; color: #fff; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
  .sep { margin: 6px 0; border-top: 1px dashed #000; }
  .row { display: flex; justify-content: space-between; gap: 8px; padding: 2px 0; }
  .row > :last-child { text-align: right; white-space: nowrap; }
  .detail { padding-left: 14px; font-size: 11px; }
  .note { font-weight: bold; }
  .total { font-size: 16px; font-weight: bold; }
`;

/**
 * Imprime un ticket au format 80 mm (imprimante thermique), avec l'imprimante choisie dans le navigateur.
 * Le contenu est ajouté sous forme de texte, jamais de HTML : le nom et les notes sont saisis par les clients.
 * Renvoie false si le navigateur a bloqué la fenêtre.
 */
export function printTicket(order: Order, restaurant: Restaurant | undefined): boolean {
  const popup = window.open("", "_blank", "width=380,height=720");
  if (!popup) return false;
  const doc = popup.document;
  doc.title = `Ticket ${order.orderNumber}`;
  const style = doc.createElement("style");
  style.textContent = STYLE;
  doc.head.append(style);

  const span = (text: string, className = "") => {
    const element = doc.createElement("span");
    element.textContent = text;
    element.className = className;
    return element;
  };
  const add = (className: string, ...texts: string[]) => {
    const line = doc.createElement("div");
    line.className = className;
    if (texts.length === 1) line.textContent = texts[0];
    else line.append(...texts.map(text => span(text)));
    doc.body.append(line);
    return line;
  };
  const separator = () => add("sep", "");
  const delivery = order.orderType === "delivery";

  if (restaurant?.name) {
    add("center name", restaurant.name);
    if (restaurant.address) add("center small", restaurant.address);
    if (restaurant.phone) add("center small", `Tél. ${restaurant.phone}`);
    separator();
  }
  add("center number", order.orderNumber);
  add("center", "").append(span(delivery ? "LIVRAISON" : "À EMPORTER", delivery ? "type delivery" : "type"));
  separator();

  add("row", "Client", order.customerName);
  if (order.customerPhone) add("row", "Téléphone", order.customerPhone);
  add("row", delivery ? "Livraison" : "Retrait", shortDateTime(order.pickupTime));
  if (delivery && order.deliveryAddress) add("note", order.deliveryAddress);
  separator();

  for (const item of order.items) {
    add("row", `${item.quantity} x ${item.productName}`, euro(item.subtotal));
    if (item.supplements.length > 0) add("detail", `+ ${item.supplements.map(s => s.name).join(", ")}`);
    if (item.comment) add("detail note", `> ${item.comment}`);
  }
  separator();

  const discount = order.discountAmount + order.loyaltyDiscount;
  if (discount > 0) add("row", "Remise", `- ${euro(discount)}`);
  if (order.deliveryCost > 0) add("row", "Frais de livraison", euro(order.deliveryCost));
  add("row total", "TOTAL", euro(order.totalAmount));
  add("row", "Paiement", order.paymentStatus === "paid" ? "Payée en ligne" : "À encaisser");

  if (order.notes) {
    separator();
    add("note", `Note : ${order.notes}`);
  }
  separator();
  add("center small", `Commande du ${shortDateTime(order.createdAt)}`);
  if (restaurant?.siret) add("center small", `SIRET ${restaurant.siret}`);
  if (restaurant?.tva) add("center small", `TVA ${restaurant.tva}`);

  popup.addEventListener("afterprint", () => popup.close());
  popup.focus();
  popup.print();
  return true;
}
