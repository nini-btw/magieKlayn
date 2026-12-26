/**
 * Supplier Orders API Routes (admin only)
 * @route GET /api/supplier-orders - List supplier orders, newest first
 * @route POST /api/supplier-orders - Create a supplier order
 */

import { NextRequest, NextResponse } from "next/server";
import { supplierOrderRepository } from "@/infrastructure/db/supplier-order.adapter";
import { getAdminSession } from "@/infrastructure/auth/supabase-auth";
import { supplierOrderSchema } from "@/domain/validation/supplier-order.schema";

/**
 * @swagger
 * /api/supplier-orders:
 *   get:
 *     tags: [Supplier orders]
 *     summary: List supplier orders, newest first (admin only)
 *     security: [{ adminSession: [] }]
 *     responses:
 *       200: { description: Supplier orders }
 *       401: { description: Unauthorized }
 */
export async function GET() {
  try {
    if (!(await getAdminSession())) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 },
      );
    }
    const data = await supplierOrderRepository.getAll();
    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error("Failed to fetch supplier orders:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch supplier orders" },
      { status: 500 },
    );
  }
}

/**
 * @swagger
 * /api/supplier-orders:
 *   post:
 *     tags: [Supplier orders]
 *     summary: Create a supplier order (admin only)
 *     security: [{ adminSession: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [items]
 *             properties:
 *               note: { type: string, maxLength: 1000 }
 *               items:
 *                 type: array
 *                 items:
 *                   type: object
 *                   properties:
 *                     productId: { type: string, format: uuid }
 *                     productName: { type: string }
 *                     sizeMl: { type: integer }
 *                     boxes: { type: integer, description: Boxes of 12 bottles }
 *     responses:
 *       201: { description: Created supplier order }
 *       400: { description: Invalid body }
 *       401: { description: Unauthorized }
 */
export async function POST(request: NextRequest) {
  try {
    if (!(await getAdminSession())) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 },
      );
    }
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
    const data = await supplierOrderRepository.create(parsed.data);
    return NextResponse.json({ success: true, data }, { status: 201 });
  } catch (error) {
    console.error("Failed to create supplier order:", error);
    return NextResponse.json(
      { success: false, error: "Failed to create supplier order" },
      { status: 500 },
    );
  }
}
