/**
 * Notification port (driven port in hexagonal architecture)
 * @module domain/ports/notifications
 */

import type { Order } from "../entities/order";

/** "not_configured" = the bot token or chat ID is missing on the server. */
export type SupplierOrderSendResult = "sent" | "not_configured" | "failed";

export interface INotificationService {
  /**
   * Notify the store owner that a new order was created.
   * Implementations must never throw — failures should be logged and
   * swallowed so a notification outage can never block order creation.
   */
  notifyNewOrder(order: Order): Promise<void>;

  /**
   * Send a supplier order's plain-text message through the same bot and
   * chats. Never throws either, but reports the outcome: the admin clicked
   * "send" and has to know whether it went out.
   */
  sendSupplierOrder(text: string): Promise<SupplierOrderSendResult>;
}
