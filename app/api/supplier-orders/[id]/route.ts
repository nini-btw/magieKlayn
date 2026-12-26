/**
 * Individual Supplier Order API Routes (admin only)
 * @route PUT /api/supplier-orders/[id] - Replace a supplier order's content
 * @route DELETE /api/supplier-orders/[id] - Delete a supplier order
 */

import { NextRequest, NextResponse } from "next/server";
import { supplierOrderRepository } from "@/infrastructure/db/supplier-order.adapter";
import { getAdminSession } from "@/infrastructure/auth/supabase-auth";
import {
  supplierOrderIdSchema,
  supplierOrderSchema,
} from "@/domain/validation/supplier-order.schema";

interface Params {
  params: Promise<{ id: string }>;
}

const notFound = () =>
  NextResponse.json(
    { success: false, error: "Supplier order not found" },
    { status: 404 },
  );

/**
 * @swagger
 * /api/supplier-orders/{id}:
 *   put:
 *     tags: [Supplier orders]
 *     summary: Replace a supplier order's note and items (admin only)
 *     security: [{ adminSession: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *     responses:
 *       200: { description: Updated supplier order }
 *       400: { description: Invalid body }
 *       401: { description: Unauthorized }
 *       404: { description: Supplier order not found }
 */
export async function PUT(request: NextRequest, { params }: Params) {
  try {
    if (!(await getAdminSession())) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 },
      );
    }
    const { id } = await params;
    if (!supplierOrderIdSchema.safeParse(id).success) return notFound();

    const parsed = supplierOrderSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: parsed.error.issues[0]?.message || "Invalid request body",
        },
        { status: 400 },
      );
    }
    const data = await supplierOrderRepository.update(id, parsed.data);
    return data ? NextResponse.json({ success: true, data }) : notFound();
  } catch (error) {
    console.error("Failed to update supplier order:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update supplier order" },
      { status: 500 },
    );
  }
}

/**
 * @swagger
 * /api/supplier-orders/{id}:
 *   delete:
 *     tags: [Supplier orders]
 *     summary: Delete a supplier order (admin only)
 *     security: [{ adminSession: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *     responses:
 *       200: { description: Supplier order deleted }
 *       401: { description: Unauthorized }
 *       404: { description: Not a valid supplier order ID }
 */
export async function DELETE(_request: NextRequest, { params }: Params) {
  try {
    if (!(await getAdminSession())) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 },
      );
    }
    const { id } = await params;
    if (!supplierOrderIdSchema.safeParse(id).success) return notFound();

    await supplierOrderRepository.delete(id);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Failed to delete supplier order:", error);
    return NextResponse.json(
      { success: false, error: "Failed to delete supplier order" },
      { status: 500 },
    );
  }
}
