/**
 * Supplier order payload validation
 * @module domain/validation/supplier-order
 */
import { z } from "zod";
import { MAX_BOXES_PER_LINE } from "../entities/supplier-order";

export const supplierOrderSchema = z.object({
  note: z.string().trim().max(1000).default(""),
  items: z
    .array(
      z.object({
        productId: z.uuid(),
        productName: z.string().trim().min(1).max(255),
        sizeMl: z.number().int().positive().max(10_000),
        boxes: z.number().int().min(1).max(MAX_BOXES_PER_LINE),
      }),
    )
    .min(1, "Add at least one product")
    .max(200)
    .refine(
      (items) => new Set(items.map((i) => i.productId)).size === items.length,
      "The same product appears twice",
    ),
});

export const supplierOrderIdSchema = z.uuid();
