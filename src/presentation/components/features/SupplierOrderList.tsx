"use client";

import { useState } from "react";
import Link from "next/link";
import { useDispatch } from "react-redux";
import { useLocale, useTranslations } from "next-intl";
import { CopyIcon, PencilIcon, PlusIcon, Trash2Icon, TruckIcon } from "lucide-react";
import {
  PIECES_PER_BOX,
  supplierOrderTotals,
  type SupplierOrder,
} from "@/domain/entities/supplier-order";
import { EmptyState } from "@/presentation/components/ui/EmptyState";
import { formatSupplierOrderDate } from "@/presentation/lib/utils";
import { addToast } from "@/presentation/store/ui/ui.slice";

export function SupplierOrderList({ initialOrders }: { initialOrders: SupplierOrder[] }) {
  const t = useTranslations("admin.supplierOrders");
  const locale = useLocale();
  const dispatch = useDispatch();
  const [orders, setOrders] = useState(initialOrders);

  async function handleDelete(id: string) {
    if (!confirm(t("deleteConfirm"))) return;
    try {
      const response = await fetch(`/api/supplier-orders/${id}`, { method: "DELETE" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      setOrders((prev) => prev.filter((order) => order.id !== id));
      dispatch(addToast({ message: t("deleted"), type: "success" }));
    } catch (error) {
      console.error("Failed to delete supplier order:", error);
      dispatch(addToast({ message: t("deleteFailed"), type: "error" }));
    }
  }

  return (
    <div dir={locale === "ar" ? "rtl" : "ltr"}>
      <div className="admin-toolbar">
        <div>
          <h1 className="admin-page-title">{t("title")}</h1>
          <p className="admin-page-subtitle">{t("subtitle", { count: PIECES_PER_BOX })}</p>
        </div>
        <Link
          href="/admin/supplier-orders/new"
          className="inline-flex items-center justify-center gap-2 rounded-full bg-foreground px-6 py-3.5 text-sm font-semibold text-(--color-white) transition-opacity hover:opacity-90"
        >
          <PlusIcon className="h-4 w-4" />
          {t("newOrder")}
        </Link>
      </div>

      <div className="admin-panel">
        {orders.length === 0 ? (
          <EmptyState icon={TruckIcon} title={t("emptyTitle")} description={t("emptyDesc")} />
        ) : (
          <ul className="divide-y divide-(--color-border)">
            {orders.map((order) => {
              const { boxes, pieces } = supplierOrderTotals(order.items);
              return (
                <li
                  key={order.id}
                  className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-4"
                >
                  <div className="min-w-0">
                    <p className="font-semibold">
                      {formatSupplierOrderDate(order.createdAt, locale)}
                    </p>
                    <p className="admin-cell-subtext">
                      {t("boxes", { count: boxes })} · {t("pieces", { count: pieces })}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <SupplierOrderStatusBadge status={order.status} />
                    <div className="admin-row-actions">
                      <Link
                        href={`/admin/supplier-orders/${order.id}`}
                        className="admin-icon-button"
                        title={t("open")}
                        aria-label={t("open")}
                      >
                        <PencilIcon className="h-4 w-4" />
                      </Link>
                      <Link
                        href={`/admin/supplier-orders/new?from=${order.id}`}
                        className="admin-icon-button"
                        title={t("duplicate")}
                        aria-label={t("duplicate")}
                      >
                        <CopyIcon className="h-4 w-4" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => handleDelete(order.id)}
                        className="admin-icon-button admin-icon-button-danger"
                        title={t("delete")}
                        aria-label={t("delete")}
                      >
                        <Trash2Icon className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

export function SupplierOrderStatusBadge({ status }: { status: SupplierOrder["status"] }) {
  const t = useTranslations("admin.supplierOrders");
  return status === "sent" ? (
    <span className="admin-badge admin-badge-success">{t("statusSent")}</span>
  ) : (
    <span className="admin-badge admin-badge-warning">{t("statusDraft")}</span>
  );
}
