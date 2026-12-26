import { notFound } from "next/navigation";
import { requireAdmin } from "@/infrastructure/auth/supabase-auth";
import { productRepository } from "@/infrastructure/db/product.adapter";
import { supplierOrderRepository } from "@/infrastructure/db/supplier-order.adapter";
import { supplierOrderIdSchema } from "@/domain/validation/supplier-order.schema";
import { SupplierOrderBuilder } from "@/presentation/components/features/SupplierOrderBuilder";

export default async function SupplierOrderPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdmin();
  const { id } = await params;
  if (!supplierOrderIdSchema.safeParse(id).success) notFound();

  const [order, products] = await Promise.all([
    supplierOrderRepository.getById(id),
    productRepository.getAll(),
  ]);
  if (!order) notFound();

  return <SupplierOrderBuilder order={order} products={products} />;
}
