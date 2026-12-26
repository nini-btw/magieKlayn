/**
 * Supplier order repository adapter
 * @module infrastructure/db/supplier-order-adapter
 */

import { desc, eq } from "drizzle-orm";
import type {
  SupplierOrder,
  SupplierOrderInput,
} from "@/domain/entities/supplier-order";
import type { ISupplierOrderRepository } from "@/domain/ports/repositories";
import { db } from "./client";
import { supplierOrders, type SupplierOrderRow } from "./schema";

export class SupplierOrderRepository implements ISupplierOrderRepository {
  // A handful of rows a month, so no pagination.
  async getAll(): Promise<SupplierOrder[]> {
    const rows = await db
      .select()
      .from(supplierOrders)
      .orderBy(desc(supplierOrders.createdAt));
    return rows.map(toEntity);
  }

  async getById(id: string): Promise<SupplierOrder | null> {
    const [row] = await db
      .select()
      .from(supplierOrders)
      .where(eq(supplierOrders.id, id))
      .limit(1);
    return row ? toEntity(row) : null;
  }

  async create(input: SupplierOrderInput): Promise<SupplierOrder> {
    const [row] = await db.insert(supplierOrders).values(input).returning();
    return toEntity(row);
  }

  async update(
    id: string,
    input: SupplierOrderInput,
  ): Promise<SupplierOrder | null> {
    const [row] = await db
      .update(supplierOrders)
      .set({ ...input, updatedAt: new Date() })
      .where(eq(supplierOrders.id, id))
      .returning();
    return row ? toEntity(row) : null;
  }

  async markSent(id: string): Promise<SupplierOrder | null> {
    const now = new Date();
    const [row] = await db
      .update(supplierOrders)
      .set({ status: "sent", sentAt: now, updatedAt: now })
      .where(eq(supplierOrders.id, id))
      .returning();
    return row ? toEntity(row) : null;
  }

  async delete(id: string): Promise<void> {
    await db.delete(supplierOrders).where(eq(supplierOrders.id, id));
  }
}

function toEntity(row: SupplierOrderRow): SupplierOrder {
  return {
    id: row.id,
    status: row.status,
    note: row.note,
    items: row.items,
    sentAt: row.sentAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export const supplierOrderRepository = new SupplierOrderRepository();
