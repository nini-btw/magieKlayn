import { NextRequest } from "next/server";

jest.mock("@/infrastructure/db/supplier-order.adapter", () => ({
  supplierOrderRepository: {
    getAll: jest.fn(),
    getById: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    markSent: jest.fn(),
    delete: jest.fn(),
  },
}));
jest.mock("@/infrastructure/auth/supabase-auth", () => ({
  getAdminSession: jest.fn(),
}));
jest.mock("@/infrastructure/telegram/telegram-notification.service", () => ({
  telegramNotificationService: { sendSupplierOrder: jest.fn() },
}));

import { GET, POST } from "./route";
import { PUT, DELETE } from "./[id]/route";
import { POST as MARK_SENT } from "./[id]/mark-sent/route";
import { POST as TELEGRAM } from "./[id]/telegram/route";
import { supplierOrderRepository } from "@/infrastructure/db/supplier-order.adapter";
import { getAdminSession } from "@/infrastructure/auth/supabase-auth";
import { telegramNotificationService } from "@/infrastructure/telegram/telegram-notification.service";

const repo = supplierOrderRepository as jest.Mocked<typeof supplierOrderRepository>;
const session = getAdminSession as jest.Mock;
const send = telegramNotificationService.sendSupplierOrder as jest.Mock;

const ID = "11111111-1111-4111-8111-111111111111";
const body = {
  note: "",
  items: [{ productId: ID, productName: "Rose Land", sizeMl: 100, boxes: 2 }],
};
const order = {
  ...body,
  id: ID,
  status: "draft" as const,
  sentAt: null,
  createdAt: "2026-12-26T12:00:00.000Z",
  updatedAt: "2026-12-26T12:00:00.000Z",
};
const req = (method = "POST", payload?: unknown) =>
  new NextRequest("http://localhost/api/supplier-orders", {
    method,
    body: payload === undefined ? undefined : JSON.stringify(payload),
  });
const params = (id = ID) => ({ params: Promise.resolve({ id }) });

beforeEach(() => {
  jest.resetAllMocks();
  jest.spyOn(console, "error").mockImplementation(() => {});
  session.mockResolvedValue({ id: "admin-1", email: "a@b.com", role: "admin" });
});

it("refuses every route to a visitor who isn't an admin", async () => {
  session.mockResolvedValue(null);
  const responses = await Promise.all([
    GET(),
    POST(req("POST", body)),
    PUT(req("PUT", body), params()),
    DELETE(req("DELETE"), params()),
    MARK_SENT(req(), params()),
    TELEGRAM(req(), params()),
  ]);
  expect(responses.map((r) => r.status)).toEqual([401, 401, 401, 401, 401, 401]);
  for (const method of Object.values(repo)) expect(method).not.toHaveBeenCalled();
  expect(send).not.toHaveBeenCalled();
});

describe("create and update", () => {
  it("creates a valid order", async () => {
    repo.create.mockResolvedValue(order);
    const res = await POST(req("POST", body));
    expect(res.status).toBe(201);
    expect(repo.create).toHaveBeenCalledWith(body);
  });

  it("rejects an empty order and a body that isn't JSON", async () => {
    expect((await POST(req("POST", { items: [] }))).status).toBe(400);
    expect((await POST(req("POST"))).status).toBe(400);
    expect(repo.create).not.toHaveBeenCalled();
  });

  it("returns 404 when updating an unknown or malformed ID", async () => {
    repo.update.mockResolvedValue(null);
    expect((await PUT(req("PUT", body), params())).status).toBe(404);
    expect((await PUT(req("PUT", body), params("nope"))).status).toBe(404);
    expect(repo.update).toHaveBeenCalledTimes(1);
  });
});

describe("send on Telegram", () => {
  it("sends the saved order's text, then marks it sent", async () => {
    repo.getById.mockResolvedValue(order);
    send.mockResolvedValue("sent");
    repo.markSent.mockResolvedValue({ ...order, status: "sent" });
    const res = await TELEGRAM(req(), params());
    expect(res.status).toBe(200);
    expect(send.mock.calls[0][0]).toContain("• Rose Land (100 ml) – 2 boîtes (24 pcs)");
    expect((await res.json()).data.status).toBe("sent");
  });

  it.each([
    ["failed", 502],
    ["not_configured", 503],
  ])("leaves the order a draft when the result is %s", async (result, status) => {
    repo.getById.mockResolvedValue(order);
    send.mockResolvedValue(result);
    const res = await TELEGRAM(req(), params());
    expect(res.status).toBe(status);
    expect((await res.json()).error).toBe(result);
    expect(repo.markSent).not.toHaveBeenCalled();
  });

  it("sends nothing for an unknown order", async () => {
    repo.getById.mockResolvedValue(null);
    expect((await TELEGRAM(req(), params())).status).toBe(404);
    expect(send).not.toHaveBeenCalled();
  });
});

it("marks an order sent by hand", async () => {
  repo.markSent.mockResolvedValue({ ...order, status: "sent" });
  expect((await MARK_SENT(req(), params())).status).toBe(200);
  repo.markSent.mockResolvedValue(null);
  expect((await MARK_SENT(req(), params())).status).toBe(404);
});
