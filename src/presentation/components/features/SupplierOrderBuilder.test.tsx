import userEvent from "@testing-library/user-event";
import type { Product } from "@/domain/entities/product";
import { renderWithProviders, screen, waitFor } from "@/presentation/test-utils";
import { SupplierOrderBuilder } from "./SupplierOrderBuilder";

jest.mock("next/navigation", () => ({ useRouter: () => ({ refresh: jest.fn() }) }));

const product = (id: string, name: string, isSoldOut = false) =>
  ({ id, name, isSoldOut, sizeMl: 100, images: [], colorHex: "#D0223A", isActive: true }) as unknown as Product;
const products = [product("p1", "Rose Land"), product("p2", "Été", true)];

const fetchMock = jest.fn();
const reply = (status: number, body: unknown) => ({
  ok: status < 400,
  status,
  json: async () => body,
});
const saved = {
  id: "order-1",
  status: "draft",
  note: "",
  items: [{ productId: "p1", productName: "Rose Land", sizeMl: 100, boxes: 2 }],
  sentAt: null,
  createdAt: "2026-12-26T12:00:00.000Z",
  updatedAt: "2026-12-26T12:00:00.000Z",
};

beforeEach(() => {
  localStorage.clear();
  fetchMock.mockReset();
  global.fetch = fetchMock;
  jest.spyOn(console, "error").mockImplementation(() => {});
});

it("counts in boxes of 12 and can't send an empty order", async () => {
  const user = userEvent.setup();
  renderWithProviders(<SupplierOrderBuilder order={null} products={products} />);
  expect(screen.getByRole("button", { name: "Send on Telegram" })).toBeDisabled();

  await user.click(screen.getByRole("button", { name: "Increase Rose Land" }));
  await user.click(screen.getByRole("button", { name: "Increase Rose Land" }));
  expect(screen.getByTestId("supplier-order-total")).toHaveTextContent("2 boxes · 24 bottles");
  expect(screen.getByRole("button", { name: "Send on Telegram" })).toBeEnabled();
});

it("finds products without accents and filters sold-out ones", async () => {
  const user = userEvent.setup();
  renderWithProviders(<SupplierOrderBuilder order={null} products={products} />);
  await user.type(screen.getByRole("searchbox"), "ete");
  expect(screen.getByText("Été")).toBeInTheDocument();
  expect(screen.queryByText("Rose Land")).not.toBeInTheDocument();
  await user.clear(screen.getByRole("searchbox"));
  await user.click(screen.getByRole("checkbox"));
  expect(screen.queryByText("Rose Land")).not.toBeInTheDocument();
});

it("saves first, then sends on Telegram and shows the order as sent", async () => {
  const user = userEvent.setup();
  fetchMock
    .mockResolvedValueOnce(reply(201, { data: saved }))
    .mockResolvedValueOnce(reply(200, { data: { ...saved, status: "sent" } }));
  renderWithProviders(<SupplierOrderBuilder order={null} products={products} />);
  await user.type(screen.getByLabelText("Number of boxes for Rose Land"), "2");
  await user.click(screen.getByRole("button", { name: "Send on Telegram" }));

  await waitFor(() => expect(screen.getByText("Sent")).toBeInTheDocument());
  expect(fetchMock.mock.calls.map(([url, init]) => `${init.method} ${url}`)).toEqual([
    "POST /api/supplier-orders",
    "POST /api/supplier-orders/order-1/telegram",
  ]);
  expect(JSON.parse(fetchMock.mock.calls[0][1].body).items[0].boxes).toBe(2);
});

it("sends nothing when saving fails, and keeps the order a draft when Telegram fails", async () => {
  const user = userEvent.setup();
  fetchMock.mockResolvedValueOnce(reply(500, { error: "x" }));
  const { store } = renderWithProviders(<SupplierOrderBuilder order={null} products={products} />);
  await user.click(screen.getByRole("button", { name: "Increase Rose Land" }));
  await user.click(screen.getByRole("button", { name: "Send on Telegram" }));
  await waitFor(() => expect(store.getState().ui.toasts[0].message).toBe("Couldn't save the order"));
  expect(fetchMock).toHaveBeenCalledTimes(1);

  fetchMock
    .mockResolvedValueOnce(reply(201, { data: saved }))
    .mockResolvedValueOnce(reply(502, { error: "failed" }));
  await user.click(screen.getByRole("button", { name: "Send on Telegram" }));
  await waitFor(() =>
    expect(store.getState().ui.toasts.at(-1)?.message).toBe("Telegram send failed. Try again."),
  );
  expect(screen.getByText("Draft")).toBeInTheDocument();
});
