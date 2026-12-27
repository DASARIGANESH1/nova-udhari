import { test, expect } from "@playwright/test";
test("Today reload with 2,000 open bills under a simulated mobile link", async ({
  page,
}) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");
  await page.getByText("Lotus Light House", { exact: true }).waitFor();
  const send = async (action: string, data: object) =>
    (await page.request.post("/api/" + action, { data })).json();
  const auth = await send("demo", { id: "15" });
  await send("verify", { code: auth.notice.match(/\d{6}/)[0] });
  const init = await send("create", { name: "Timing Lab" });
  const rows = Array.from({ length: 2000 }, (_, i) => ({
    name: "Example Store " + (i % 200),
    number: String(i),
    date: "01-01-2025",
    pending: "1000",
  }));
  const batch = await page.request.post("/api/rpc", {
    data: {
      name: "nova_import",
      p: { org: init.org.id, rows, reportDate: "2025-11-01" },
    },
  });
  expect((await batch.json()).accepted).toBe(rows.length);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 70,
    downloadThroughput: 10000000 / 8,
    uploadThroughput: 3000000 / 8,
    connectionType: "cellular4g",
  });
  const start = Date.now();
  await page.reload();
  await page.getByText("Example Store 0", { exact: true }).waitFor();
  const ms = Date.now() - start;
  console.log("Today warm reload, 2000 bills, 10 Mbps/70 ms (ms)", ms);
  expect(await page.locator(".fu-person").count()).toBe(200);
});
