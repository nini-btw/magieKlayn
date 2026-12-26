"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useDispatch } from "react-redux";
import { useLocale, useTranslations } from "next-intl";
import {
  ArrowLeftIcon,
  CheckIcon,
  CopyIcon,
  MessageCircleIcon,
  MinusIcon,
  PlusIcon,
  SaveIcon,
  SearchIcon,
  SendIcon,
  XIcon,
} from "lucide-react";
import type { Product } from "@/domain/entities/product";
import {
  MAX_BOXES_PER_LINE,
  PIECES_PER_BOX,
  formatSupplierOrderText,
  supplierOrderTotals,
  toWhatsAppNumber,
  type SupplierOrder,
  type SupplierOrderItem,
} from "@/domain/entities/supplier-order";
import { Button } from "@/presentation/components/ui/Button";
import { formatSupplierOrderDate } from "@/presentation/lib/utils";
import { addToast, type Toast } from "@/presentation/store/ui/ui.slice";
import { SupplierOrderStatusBadge } from "./SupplierOrderList";

// Per-browser conveniences; a saved order lives in the database.
const WHATSAPP_KEY = "magieklayn-supplier-whatsapp";
const DRAFT_KEY = "magieklayn-supplier-order-draft";

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Storage unavailable (e.g. private browsing): the page works without it.
  }
}

/** Lowercase without accents, so "ete" finds "Été". */
function normalize(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

interface Props {
  order: SupplierOrder | null;
  /** Lines to start a new order from ("Duplicate"). */
  initialItems?: SupplierOrderItem[];
  products: Product[];
}

type Action = "save" | "telegram" | "whatsapp" | "copy" | "markSent";

export function SupplierOrderBuilder({ order: savedOrder, initialItems, products }: Props) {
  const t = useTranslations("admin.supplierOrders");
  const locale = useLocale();
  const router = useRouter();
  const dispatch = useDispatch();

  const [order, setOrder] = useState(savedOrder);
  const [items, setItems] = useState(savedOrder?.items ?? initialItems ?? []);
  const [note, setNote] = useState(savedOrder?.note ?? "");
  const [dirty, setDirty] = useState(!savedOrder && Boolean(initialItems?.length));
  const [busy, setBusy] = useState<Action | null>(null);
  const [query, setQuery] = useState("");
  const [onlySoldOut, setOnlySoldOut] = useState(false);
  const [whatsApp, setWhatsApp] = useState("");
  const [now] = useState(() => new Date());

  const toast = (message: string, type: Toast["type"] = "success") =>
    dispatch(addToast({ message, type }));

  // Browser-only state is restored after mount so the server and client
  // render the same HTML.
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    setWhatsApp(readStorage(WHATSAPP_KEY) ?? "");
    if (savedOrder || initialItems?.length) return;
    try {
      const draft = JSON.parse(readStorage(DRAFT_KEY) ?? "null");
      if (!Array.isArray(draft?.items) || draft.items.length === 0) return;
      setItems(draft.items);
      setNote(draft.note ?? "");
      setDirty(true);
      dispatch(addToast({ message: t("draftRestored"), type: "info" }));
    } catch {
      writeStorage(DRAFT_KEY, null);
    }
  }, [savedOrder, initialItems, dispatch, t]);

  useEffect(() => {
    if (order || !dirty) return;
    writeStorage(DRAFT_KEY, items.length ? JSON.stringify({ items, note }) : null);
  }, [order, dirty, items, note]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const search = normalize(query);
  const visibleProducts = products
    .filter((p) => (!onlySoldOut || p.isSoldOut) && normalize(p.name).includes(search))
    .sort((a, b) => a.name.localeCompare(b.name, "fr"));

  const totals = supplierOrderTotals(items);
  const message = formatSupplierOrderText({ items, note }, now);
  const empty = items.length === 0;

  function setBoxes(product: Product, value: number) {
    const boxes = Math.min(MAX_BOXES_PER_LINE, Math.max(0, Math.floor(value) || 0));
    setDirty(true);
    setItems((prev) => {
      if (boxes === 0) return prev.filter((item) => item.productId !== product.id);
      if (prev.some((item) => item.productId === product.id)) {
        return prev.map((item) =>
          item.productId === product.id ? { ...item, boxes } : item,
        );
      }
      return [
        ...prev,
        { productId: product.id, productName: product.name, sizeMl: product.sizeMl, boxes },
      ];
    });
  }

  async function request(path: string, method: string, body?: unknown): Promise<SupplierOrder> {
    const response = await fetch(`/api/supplier-orders${path}`, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    return result.data;
  }

  /** Saves if anything changed. Returns the order's ID, or null on failure. */
  async function persist(): Promise<string | null> {
    if (order && !dirty) return order.id;
    try {
      const saved = await request(
        order ? `/${order.id}` : "",
        order ? "PUT" : "POST",
        { note, items },
      );
      setOrder(saved);
      setDirty(false);
      if (!order) {
        writeStorage(DRAFT_KEY, null);
        // Reloading the page must open this order, not a blank one. Not
        // router.replace: that would remount the page mid-action.
        window.history.replaceState(null, "", `/admin/supplier-orders/${saved.id}`);
      }
      return saved.id;
    } catch (error) {
      console.error("Failed to save supplier order:", error);
      toast(t("saveFailed"), "error");
      return null;
    }
  }

  async function run(action: Action, task: (id: string) => Promise<void> | void) {
    setBusy(action);
    const id = await persist();
    if (id) await task(id);
    // Refreshes the list page Next may have cached.
    router.refresh();
    setBusy(null);
  }

  const handleTelegram = () =>
    run("telegram", async (id) => {
      try {
        setOrder(await request(`/${id}/telegram`, "POST"));
        toast(t("telegramSent"));
      } catch (error) {
        console.error("Failed to send supplier order:", error);
        const notConfigured = error instanceof Error && error.message === "not_configured";
        toast(t(notConfigured ? "telegramNotConfigured" : "telegramFailed"), "error");
      }
    });

  function handleWhatsApp() {
    // Opened inside the click so pop-up blockers allow it, then pointed at
    // WhatsApp once the order is saved.
    const popup = window.open("", "_blank");
    let opened = false;
    void run("whatsapp", () => {
      const url = `https://wa.me/${toWhatsAppNumber(whatsApp)}?text=${encodeURIComponent(message)}`;
      if (popup) popup.location.href = url;
      else window.location.href = url;
      opened = true;
    }).then(() => {
      if (!opened) popup?.close();
    });
  }

  const handleCopy = () =>
    run("copy", async () => {
      try {
        await navigator.clipboard.writeText(message);
        toast(t("copied"));
      } catch {
        toast(t("copyFailed"), "error");
      }
    });

  const handleMarkSent = () =>
    run("markSent", async (id) => {
      try {
        setOrder(await request(`/${id}/mark-sent`, "POST"));
        toast(t("markedSent"));
      } catch (error) {
        console.error("Failed to mark supplier order as sent:", error);
        toast(t("saveFailed"), "error");
      }
    });

  return (
    <div dir={locale === "ar" ? "rtl" : "ltr"}>
      <Link href="/admin/supplier-orders" className="admin-panel-link mb-4">
        <ArrowLeftIcon className="h-4 w-4 rtl:rotate-180" />
        {t("back")}
      </Link>
      <div className="mb-8 flex flex-wrap items-center gap-4">
        <h1 className="admin-page-title">
          {savedOrder
            ? t("editTitle", { date: formatSupplierOrderDate(savedOrder.createdAt, locale) })
            : t("newTitle")}
        </h1>
        {order && <SupplierOrderStatusBadge status={order.status} />}
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <section className="admin-panel p-4 sm:p-6">
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute start-4 top-1/2 h-4 w-4 -translate-y-1/2 text-(--color-text-secondary)" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("search")}
              aria-label={t("search")}
              className="w-full rounded-(--radius-card) border border-(--color-border) py-3 ps-11 pe-4 text-base outline-none focus:border-foreground"
            />
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={onlySoldOut}
                onChange={(event) => setOnlySoldOut(event.target.checked)}
                className="h-4 w-4 accent-foreground"
              />
              {t("onlySoldOut")}
            </label>
            <span className="admin-tag">{t("boxOf", { count: PIECES_PER_BOX })}</span>
          </div>

          <ul className="mt-4 divide-y divide-(--color-border) border-t border-(--color-border)">
            {visibleProducts.length === 0 && (
              <li className="py-10 text-center text-sm text-(--color-text-secondary)">
                {t("noProducts")}
              </li>
            )}
            {visibleProducts.map((product) => {
              const boxes = items.find((item) => item.productId === product.id)?.boxes ?? 0;
              return (
                <li
                  key={product.id}
                  className="flex items-center justify-between gap-3 py-3"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <div
                      className="admin-product-thumb"
                      style={{
                        backgroundColor: `color-mix(in srgb, ${product.colorHex} 14%, white)`,
                      }}
                    >
                      {product.images[0] && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={product.images[0]} alt="" className="admin-product-thumb-img" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium">{product.name}</p>
                      <p className="admin-cell-subtext">
                        {product.sizeMl} ml
                        {product.isSoldOut && (
                          <span className="text-[#c0392b]"> · {t("soldOut")}</span>
                        )}
                        {!product.isActive && ` · ${t("inactive")}`}
                        {boxes > 0 && ` · ${t("pieces", { count: boxes * PIECES_PER_BOX })}`}
                      </p>
                    </div>
                  </div>
                    <div
                      dir="ltr"
                      className="flex shrink-0 items-center rounded-full border border-(--color-border)"
                    >
                      <button
                        type="button"
                        onClick={() => setBoxes(product, boxes - 1)}
                        disabled={boxes === 0}
                        aria-label={t("decrease", { name: product.name })}
                        className="flex h-11 w-11 items-center justify-center rounded-full disabled:opacity-30"
                      >
                        <MinusIcon className="h-4 w-4" />
                      </button>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={boxes}
                        onChange={(event) =>
                          setBoxes(product, Number(event.target.value.replace(/\D/g, "")))
                        }
                        onFocus={(event) => event.target.select()}
                        aria-label={t("quantityFor", { name: product.name })}
                        className="w-10 text-center text-base font-semibold outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setBoxes(product, boxes + 1)}
                        disabled={boxes >= MAX_BOXES_PER_LINE}
                        aria-label={t("increase", { name: product.name })}
                        className="flex h-11 w-11 items-center justify-center rounded-full disabled:opacity-30"
                      >
                        <PlusIcon className="h-4 w-4" />
                      </button>
                    </div>
                </li>
              );
            })}
          </ul>
        </section>

        <aside className="admin-panel space-y-5 p-4 sm:p-6 xl:sticky xl:top-6">
          <h2 className="admin-panel-title">{t("summary")}</h2>

          {empty ? (
            <p className="text-sm text-(--color-text-secondary)">{t("emptyOrder")}</p>
          ) : (
            <>
              <ul className="space-y-1">
                {items.map((item) => (
                  <li key={item.productId} className="flex items-center gap-2 text-sm">
                    <span className="min-w-0 flex-1">{item.productName}</span>
                    <span className="font-semibold">{t("boxes", { count: item.boxes })}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setItems((prev) =>
                          prev.filter((line) => line.productId !== item.productId),
                        );
                        setDirty(true);
                      }}
                      aria-label={t("remove", { name: item.productName })}
                      className="admin-icon-button"
                    >
                      <XIcon className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
              <p
                data-testid="supplier-order-total"
                className="flex justify-between border-t border-(--color-border) pt-4 font-semibold"
              >
                <span>{t("total")}</span>
                <span>
                  {t("boxes", { count: totals.boxes })} · {t("pieces", { count: totals.pieces })}
                </span>
              </p>
            </>
          )}

          <label className="block text-sm font-medium">
            {t("note")}
            <textarea
              value={note}
              onChange={(event) => {
                setNote(event.target.value);
                setDirty(true);
              }}
              maxLength={1000}
              rows={2}
              placeholder={t("notePlaceholder")}
              className="mt-2 w-full rounded-(--radius-main) border border-(--color-border) px-3 py-2 text-base font-normal outline-none focus:border-foreground"
            />
          </label>

          {!empty && (
            <details>
              <summary className="cursor-pointer text-sm font-medium">{t("preview")}</summary>
              <pre
                dir="ltr"
                className="mt-2 rounded-(--radius-main) bg-(--color-bg-soft) p-3 font-sans text-xs whitespace-pre-wrap"
              >
                {message}
              </pre>
            </details>
          )}

          <Button
            fullWidth
            onClick={handleTelegram}
            isLoading={busy === "telegram"}
            disabled={empty || busy !== null}
            className="bg-foreground! text-(--color-white)!"
          >
            <SendIcon className="h-4 w-4" />
            {t("telegram")}
          </Button>

          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => run("save", () => void toast(t("saved")))}
              disabled={empty || busy !== null}
            >
              <SaveIcon className="h-4 w-4" />
              {t("save")}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleCopy}
              disabled={empty || busy !== null}
            >
              <CopyIcon className="h-4 w-4" />
              {t("copy")}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleWhatsApp}
              disabled={empty || busy !== null}
            >
              <MessageCircleIcon className="h-4 w-4" />
              {t("whatsapp")}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleMarkSent}
              disabled={empty || busy !== null || order?.status === "sent"}
            >
              <CheckIcon className="h-4 w-4" />
              {t("markSent")}
            </Button>
          </div>

          <label className="block text-sm font-medium">
            {t("whatsappNumber")}
            <input
              type="tel"
              dir="ltr"
              value={whatsApp}
              onChange={(event) => {
                setWhatsApp(event.target.value);
                writeStorage(WHATSAPP_KEY, event.target.value || null);
              }}
              placeholder="0550 00 00 00"
              className="mt-2 w-full rounded-(--radius-main) border border-(--color-border) px-3 py-2 text-base font-normal outline-none focus:border-foreground"
            />
            <span className="admin-cell-subtext mt-1 block font-normal">{t("whatsappHint")}</span>
          </label>
        </aside>
      </div>
    </div>
  );
}
