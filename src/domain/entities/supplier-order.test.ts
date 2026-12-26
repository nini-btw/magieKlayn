import {
  formatSupplierOrderText,
  supplierOrderTotals,
  toWhatsAppNumber,
} from "./supplier-order";
import { supplierOrderSchema } from "../validation/supplier-order.schema";

const ID_A = "11111111-1111-4111-8111-111111111111";
const ID_B = "22222222-2222-4222-8222-222222222222";
const items = [
  { productId: ID_A, productName: "Rose Land", sizeMl: 100, boxes: 2 },
  { productId: ID_B, productName: "Carat", sizeMl: 100, boxes: 1 },
];

describe("supplierOrderTotals", () => {
  it("counts 12 bottles per box", () => {
    expect(supplierOrderTotals(items)).toEqual({ boxes: 3, pieces: 36 });
    expect(supplierOrderTotals([])).toEqual({ boxes: 0, pieces: 0 });
  });
});

describe("formatSupplierOrderText", () => {
  it("lists every line in boxes and bottles, with the total and note", () => {
    const text = formatSupplierOrderText(
      { items, note: "  Livraison mardi " },
      new Date("2026-12-26T12:00:00Z"),
    );
    expect(text).toBe(
      [
        "COMMANDE MAGIE KLAYN – 26/12/2026",
        "",
        "• Rose Land (100 ml) – 2 boîtes (24 pcs)",
        "• Carat (100 ml) – 1 boîte (12 pcs)",
        "",
        "TOTAL : 3 boîtes (36 pcs)",
        "",
        "Note : Livraison mardi",
      ].join("\n"),
    );
  });

  it("uses the Algerian date and leaves out an empty note", () => {
    // 23:30 UTC is already the next day in Algiers (UTC+1).
    const text = formatSupplierOrderText(
      { items, note: " " },
      new Date("2026-12-26T23:30:00Z"),
    );
    expect(text).toContain("27/12/2026");
    expect(text).not.toContain("Note");
  });
});

describe("toWhatsAppNumber", () => {
  it.each([
    ["0550 12 34 56", "213550123456"],
    ["+213 550 12 34 56", "213550123456"],
    ["00213550123456", "213550123456"],
    ["", ""],
  ])("turns %p into %p", (raw, expected) => {
    expect(toWhatsAppNumber(raw)).toBe(expected);
  });
});

describe("supplierOrderSchema", () => {
  it("accepts a valid order and defaults the note", () => {
    expect(supplierOrderSchema.parse({ items })).toEqual({ items, note: "" });
  });

  it.each([
    ["no items", []],
    ["zero boxes", [{ ...items[0], boxes: 0 }]],
    ["half a box", [{ ...items[0], boxes: 1.5 }]],
    ["a bad product ID", [{ ...items[0], productId: "x" }]],
    ["the same product twice", [items[0], items[0]]],
  ])("rejects %s", (_label, badItems) => {
    expect(supplierOrderSchema.safeParse({ items: badItems }).success).toBe(false);
  });
});
