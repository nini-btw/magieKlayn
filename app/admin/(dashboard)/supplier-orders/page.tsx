import { requireAdmin } from "@/infrastructure/auth/supabase-auth";
import { supplierOrderRepository } from "@/infrastructure/db/supplier-order.adapter";
import { SupplierOrderList } from "@/presentation/components/features/SupplierOrderList";

export default async function SupplierOrdersPage() {
  await requireAdmin();
  return <SupplierOrderList initialOrders={await supplierOrderRepository.getAll()} />;
}
