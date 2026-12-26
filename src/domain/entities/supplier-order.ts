/**
 * Supplier (restock) order entity and message formatting
 * @module domain/entities/supplier-order
 *
 * What the store orders FROM its supplier — unrelated to customer orders.
 * The supplier only sells full boxes, so quantities are always boxes.
 */

/** Bottles in one supplier box. Not the 4-bottle customer coffret. */
export const PIECES_PER_BOX = 12;

export const MAX_BOXES_PER_LINE = 1000;

export type SupplierOrderStatus = "draft" | "sent";

/** Snapshot line, so history survives a product being renamed or deleted. */
export interface SupplierOrderItem {
  productId: string;
  productName: string;
  sizeMl: number;
  /** Number of boxes, not bottles. */
  boxes: number;
}

export interface SupplierOrder {
  id: string;
  status: SupplierOrderStatus;
  note: string;
  items: SupplierOrderItem[];
  /** ISO dates: this entity goes straight to client components and JSON. */
  sentAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SupplierOrderInput {
  note: string;
  items: SupplierOrderItem[];
}

export function supplierOrderTotals(items: SupplierOrderItem[]) {
  const boxes = items.reduce((sum, item) => sum + item.boxes, 0);
  return { boxes, pieces: boxes * PIECES_PER_BOX };
}

function formatQuantity(boxes: number): string {
  return `${boxes} ${boxes === 1 ? "boîte" : "boîtes"} (${boxes * PIECES_PER_BOX} pcs)`;
}

/**
 * The message the supplier receives. Always French, whatever language the
 * admin uses, and shared by the preview, copy, WhatsApp and Telegram so
 * they can't differ. The date is Algerian time: the server runs in UTC.
 */
export function formatSupplierOrderText(
  order: SupplierOrderInput,
  date: Date,
): string {
  const day = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Africa/Algiers",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
  const note = order.note.trim();

  return [
    `COMMANDE MAGIE KLAYN – ${day}`,
    "",
    ...order.items.map(
      (item) =>
        `• ${item.productName} (${item.sizeMl} ml) – ${formatQuantity(item.boxes)}`,
    ),
    "",
    `TOTAL : ${formatQuantity(supplierOrderTotals(order.items).boxes)}`,
    ...(note ? ["", `Note : ${note}`] : []),
  ].join("\n");
}

/**
 * Digits-only international number for wa.me. Algerian local numbers
 * (05…, 06…, 07…) get the 213 prefix; empty stays empty, which makes
 * WhatsApp ask for the contact.
 */
export function toWhatsAppNumber(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("00")) return digits.slice(2);
  if (digits.startsWith("0")) return `213${digits.slice(1)}`;
  return digits;
}
