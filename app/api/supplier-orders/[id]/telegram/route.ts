/**
 * @route POST /api/supplier-orders/[id]/telegram - Send the saved order
 * through the store's order bot, then mark it as sent. Admin only.
 *
 * The message is built here from the saved order, never taken from the
 * request, so this route can't be used to post arbitrary text.
 */

import { NextRequest, NextResponse } from "next/server";
import { supplierOrderRepository } from "@/infrastructure/db/supplier-order.adapter";
import { getAdminSession } from "@/infrastructure/auth/supabase-auth";
import { telegramNotificationService } from "@/infrastructure/telegram/telegram-notification.service";
import { formatSupplierOrderText } from "@/domain/entities/supplier-order";
import { supplierOrderIdSchema } from "@/domain/validation/supplier-order.schema";

/**
 * @swagger
 * /api/supplier-orders/{id}/telegram:
 *   post:
 *     tags: [Supplier orders]
 *     summary: Send a supplier order through the Telegram bot (admin only)
 *     security: [{ adminSession: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *     responses:
 *       200: { description: Sent; returns the updated supplier order }
 *       401: { description: Unauthorized }
 *       404: { description: Supplier order not found }
 *       502: { description: Telegram did not accept the message }
 *       503: { description: Telegram is not configured on the server }
 */
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    if (!(await getAdminSession())) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 },
      );
    }
    const { id } = await params;
    const order = supplierOrderIdSchema.safeParse(id).success
      ? await supplierOrderRepository.getById(id)
      : null;
    if (!order) {
      return NextResponse.json(
        { success: false, error: "Supplier order not found" },
        { status: 404 },
      );
    }

    const result = await telegramNotificationService.sendSupplierOrder(
      formatSupplierOrderText(order, new Date()),
    );
    if (result !== "sent") {
      return NextResponse.json(
        { success: false, error: result },
        { status: result === "not_configured" ? 503 : 502 },
      );
    }

    const data = await supplierOrderRepository.markSent(id);
    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error("Failed to send supplier order:", error);
    return NextResponse.json(
      { success: false, error: "Failed to send supplier order" },
      { status: 500 },
    );
  }
}
