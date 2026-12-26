import { requireAdmin } from "@/infrastructure/auth/supabase-auth";
import { productRepository } from "@/infrastructure/db/product.adapter";
import { supplierOrderRepository } from "@/infrastructure/db/supplier-order.adapter";
import { supplierOrderIdSchema } from "@/domain/validation/supplier-order.schema";
import { SupplierOrderBuilder } from "@/presentation/components/features/SupplierOrderBuilder";

// ?from=<id> starts a new order pre-filled with a past one ("Duplicate").
export default async function NewSupplierOrderPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string | string[] }>;
}) {
  await requireAdmin();
  const { from } = await searchParams;
  const [products, source] = await Promise.all([
    productRepository.getAll(),
    supplierOrderIdSchema.safeParse(from).success
      ? supplierOrderRepository.getById(from as string)
      : null,
  ]);

  // Copied lines take the product's current name and size; lines whose
  // product no longer exists are dropped.
  const initialItems = source?.items.flatMap((item) => {
    const product = products.find((p) => p.id === item.productId);
    return product
      ? [{ ...item, productName: product.name, sizeMl: product.sizeMl }]
      : [];
  });

  return (
    <SupplierOrderBuilder
      key={source?.id ?? "blank"}
      order={null}
      initialItems={initialItems}
      products={products}
    />
  );
}
