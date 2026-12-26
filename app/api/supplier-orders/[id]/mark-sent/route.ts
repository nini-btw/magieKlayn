/**
 * @route POST /api/supplier-orders/[id]/mark-sent - Mark as sent by hand
 * (after copy/WhatsApp, which the server can't see happen). Admin only.
 */

import { NextRequest, NextResponse } from "next/server";
import { supplierOrderRepository } from "@/infrastructure/db/supplier-order.adapter";
import { getAdminSession } from "@/infrastructure/auth/supabase-auth";
import { supplierOrderIdSchema } from "@/domain/validation/supplier-order.schema";

/**
 * @swagger
 * /api/supplier-orders/{id}/mark-sent:
 *   post:
 *     tags: [Supplier orders]
 *     summary: Mark a supplier order as sent (admin only)
 *     security: [{ adminSession: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *     responses:
 *       200: { description: Updated supplier order }
 *       401: { description: Unauthorized }
 *       404: { description: Supplier order not found }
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
    const data = supplierOrderIdSchema.safeParse(id).success
      ? await supplierOrderRepository.markSent(id)
      : null;
    if (!data) {
      return NextResponse.json(
        { success: false, error: "Supplier order not found" },
        { status: 404 },
      );
    }
    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error("Failed to mark supplier order as sent:", error);
    return NextResponse.json(
      { success: false, error: "Failed to mark supplier order as sent" },
      { status: 500 },
    );
  }
}
