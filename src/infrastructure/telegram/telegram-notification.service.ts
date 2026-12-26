/**
 * Telegram notification service adapter
 * @module infrastructure/telegram/telegram-notification.service
 *
 * Security notes:
 * - Bot token lives only in server env vars, never sent to the client.
 * - Messages only ever go to chat IDs listed in OWNER_CHAT_IDS, fixed
 *   values set by the store owner in env — no request-supplied value
 *   can redirect a notification.
 * - Any customer-supplied text (name, phone, gift note) is HTML-escaped
 *   before being interpolated, since we use parse_mode: "HTML".
 * - Errors are logged, never thrown, so Telegram being down (or one bad
 *   chat ID) can't fail order creation.
 */

import type {
  INotificationService,
  SupplierOrderSendResult,
} from "@/domain/ports/notifications";
import type { Order } from "@/domain/entities/order";

const TELEGRAM_API_BASE = "https://api.telegram.org";

// Telegram's limit is 4096; the margin leaves room for HTML escaping.
const MAX_MESSAGE_LENGTH = 3500;

export class TelegramNotificationService implements INotificationService {
  private readonly botToken = process.env.TELEGRAM_BOT_TOKEN;
  private readonly ownerChatIds = this.parseChatIds(
    process.env.TELEGRAM_OWNER_CHAT_ID,
  );

  private parseChatIds(raw: string | undefined): string[] {
    if (!raw) return [];
    return raw
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean);
  }

  async notifyNewOrder(order: Order): Promise<void> {
    if (!this.botToken || this.ownerChatIds.length === 0) {
      console.warn(
        "[TelegramNotificationService] Missing TELEGRAM_BOT_TOKEN or TELEGRAM_OWNER_CHAT_ID — skipping notification",
      );
      return;
    }

    const text = this.formatOrderMessage(order);

    await Promise.all(
      this.ownerChatIds.map((chatId) => this.sendToChat(chatId, text)),
    );
  }

  async sendSupplierOrder(text: string): Promise<SupplierOrderSendResult> {
    if (!this.botToken || this.ownerChatIds.length === 0) {
      return "not_configured";
    }

    const messages = this.splitMessage(text).map((part) =>
      this.escapeHtml(part),
    );
    const delivered = await Promise.all(
      this.ownerChatIds.map(async (chatId) => {
        // One at a time, so the parts arrive in order.
        for (const message of messages) {
          if (!(await this.sendToChat(chatId, message))) return false;
        }
        return true;
      }),
    );
    // One stale chat ID must not make a delivered order look failed; the
    // failing chat is already logged by sendToChat.
    return delivered.some(Boolean) ? "sent" : "failed";
  }

  /** Splits on line breaks; no single line can reach the limit. */
  private splitMessage(text: string): string[] {
    const parts: string[] = [];
    let current = "";
    for (const line of text.split("\n")) {
      if (current && current.length + line.length + 1 > MAX_MESSAGE_LENGTH) {
        parts.push(current);
        current = line;
      } else {
        current = current ? `${current}\n${line}` : line;
      }
    }
    return [...parts, current];
  }

  /** Returns whether Telegram accepted the message. */
  private async sendToChat(chatId: string, text: string): Promise<boolean> {
    try {
      const response = await fetch(
        `${TELEGRAM_API_BASE}/bot${this.botToken}/sendMessage`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: chatId,
            text,
            parse_mode: "HTML",
          }),
          signal: AbortSignal.timeout(10_000),
        },
      );

      if (!response.ok) {
        console.error(
          `[TelegramNotificationService] Telegram API error for chat ${chatId} (${response.status}): ${await response.text()}`,
        );
      }
      return response.ok;
    } catch (error) {
      console.error(
        `[TelegramNotificationService] Failed to send notification to chat ${chatId}:`,
        error,
      );
      return false;
    }
  }

  private formatOrderMessage(order: Order): string {
    const itemsList = order.items
      .map(
        (item) =>
          `  • ${this.escapeHtml(item.productName)} × ${item.quantity} — ${item.priceSnapshot} DA`,
      )
      .join("\n");

    const packagingLine =
      order.packagingType === "luxury_coffret" && order.boxColors?.length
        ? `🎁 ${order.boxColors.length}× Coffret de luxe (${order.boxColors.join(", ")})`
        : "";

    const deliveryTypeLabel =
      order.deliveryType === "home"
        ? "Livraison à domicile"
        : order.deliveryType === "store_pickup"
          ? "Retrait en magasin"
          : "Stop Desk";

    const deliveryLine = [order.communeName, order.wilayaName, deliveryTypeLabel]
      .filter(Boolean)
      .join(" — ");

    const stopdeskLine =
      order.deliveryType === "stop_desk" && order.stopdeskCommuneName
        ? `🏤 Point Stop Desk: ${this.escapeHtml(order.stopdeskCommuneName)}`
        : "";

    const giftNoteLine = order.giftNote
      ? `📝 Note: ${this.escapeHtml(order.giftNote)}`
      : "";

    return [
      "🛍️ <b>Nouvelle commande !</b>",
      "",
      `👤 ${this.escapeHtml(order.fullName)}`,
      `📞 ${this.escapeHtml(order.phone)}`,
      "",
      itemsList,
      packagingLine,
      "",
      `📍 ${this.escapeHtml(deliveryLine)}`,
      stopdeskLine,
      `💰 Total: <b>${order.totalAmount} DA</b>`,
      giftNoteLine,
    ]
      .filter((line) => line !== "")
      .join("\n");
  }

  private escapeHtml(text: string): string {
    return text
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }
}

export const telegramNotificationService = new TelegramNotificationService();
