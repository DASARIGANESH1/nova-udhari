import { chromium } from "playwright";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { mkdirSync, writeFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
const p = await browser.newPage({ viewport: { width: 1280, height: 920 } });
p.setDefaultTimeout(18000);
p.on("pageerror", (e) => console.error(e.message.slice(0, 180)));
await p.goto(pathToFileURL(resolve(process.argv[2])).href);
const text = (x) => p.getByText(x, { exact: true });
const button = (x) => p.getByRole("button", { name: x, exact: true });
const click = async (x) => {
  await button(x).click();
  await sleep(460);
};
const go = async (x) => {
  await click(x);
  await p.evaluate(() => window.scrollTo(0, 0));
};
const name = "Lotus Light House";
await text(name).waitFor();
await p.screenshot({ path: "evidence/desktop.png", fullPage: true });
const dir = process.argv[3] || "test-results/walkthrough";
mkdirSync(dir, { recursive: true });
let n = 0,
  record = true;
async function frames() {
  while (record) {
    const now = Date.now();
    const frame = await p.screenshot({ type: "jpeg", quality: 87 });
    writeFileSync(dir + "/" + String(++n).padStart(5, "0") + ".jpg", frame);
    await sleep(Math.max(0, 125 - (Date.now() - now)));
  }
}
const pending = frames();
try {
  await sleep(1450);
  await text(name).click();
  await p.getByText(/Namaste/).waitFor();
  await sleep(1900);
  await click("Simulate WhatsApp");
  await sleep(1100);
  await click("I did not send");
  await click("Next customer");
  await p.getByText(/नमस्ते/).waitFor();
  await sleep(1300);
  await click("Next customer");
  await p.getByText(/नमस्कार/).waitFor();
  await sleep(1300);
  await click("Close customer");
  await go("Calls");
  await text("Saanvi Electricals").click();
  await sleep(1700);
  await click("Close customer");
  await go("Contacts");
  await sleep(900);
  await go("Import");
  await click("Load sample · 2,000 rows");
  await click("Validate and preview");
  await p.getByText(/Preview only. 1995 accepted/).waitFor();
  await sleep(1600);
  await click("Confirm import");
  await p.getByText(/Import complete. 1995 accepted/).waitFor();
  await sleep(1600);
  await go("Today");
  await sleep(1400);
  await go("Demo accounts");
  await click("Owner A");
  await go("Dashboard");
  await text("Net overdue").waitFor();
  await p.screenshot({ path: "evidence/dashboard.png", fullPage: true });
  await sleep(1800);
  await go("Settings");
  await sleep(1150);
  await go("Today");
  console.log(
    "PASS standalone preview, multilingual follow-ups, STOP, sample import, dashboard and settings",
  );
} finally {
  record = false;
  await pending;
  await browser.close();
  console.log("frames", n);
}
