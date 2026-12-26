import { TelegramNotificationService } from "./telegram-notification.service";

const fetchMock = jest.fn();
const env = { ...process.env };

function service(chatIds = "111,222") {
  process.env.TELEGRAM_BOT_TOKEN = "test-token";
  process.env.TELEGRAM_OWNER_CHAT_ID = chatIds;
  return new TelegramNotificationService();
}
const sentBodies = () => fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body));

beforeEach(() => {
  fetchMock.mockReset().mockResolvedValue(new Response("{}"));
  global.fetch = fetchMock;
  jest.spyOn(console, "error").mockImplementation(() => {});
});
afterAll(() => {
  process.env = env;
});

describe("sendSupplierOrder", () => {
  it("sends escaped text to every order-alert chat", async () => {
    expect(await service().sendSupplierOrder("Rose & <Oud>")).toBe("sent");
    expect(sentBodies()).toEqual([
      { chat_id: "111", text: "Rose &amp; &lt;Oud&gt;", parse_mode: "HTML" },
      { chat_id: "222", text: "Rose &amp; &lt;Oud&gt;", parse_mode: "HTML" },
    ]);
  });

  it("splits a long order into messages without losing a line", async () => {
    const text = Array.from({ length: 200 }, (_, i) => `• Parfum ${i} – 2 boîtes (24 pcs)`).join("\n");
    expect(await service("111").sendSupplierOrder(text)).toBe("sent");
    const texts = sentBodies().map((b) => b.text);
    expect(texts.length).toBeGreaterThan(1);
    expect(texts.every((part) => part.length <= 4096)).toBe(true);
    expect(texts.join("\n")).toBe(text);
  });

  it("is sent when one of the chats works, failed when none does", async () => {
    fetchMock.mockResolvedValueOnce(new Response("bad", { status: 400 }));
    expect(await service().sendSupplierOrder("x")).toBe("sent");
    fetchMock.mockRejectedValue(new Error("offline"));
    expect(await service().sendSupplierOrder("x")).toBe("failed");
  });

  it("reports a missing setup without calling Telegram", async () => {
    expect(await service("").sendSupplierOrder("x")).toBe("not_configured");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
