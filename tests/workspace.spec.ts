import { test, expect, type Page } from "@playwright/test";
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const demo = async (p: Page, name: string) => {
  await button(p, "Demo accounts").click();
  await button(p, name).click();
  await expect(p.getByRole("dialog")).toBeHidden();
};
test("mobile Staff A and B see their own customers and details", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 360, height: 800 });
  await p.goto("/");
  await expect(p.locator("h1")).toHaveText("Aaroh Electricals");
  await expect(button(p, "Team")).toHaveCount(0);
  await expect(p.getByText("Aster Tools")).toHaveCount(0);
  expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(
    360,
  );
  await p.screenshot({ path: "test-results/mobile.png", fullPage: true });
  await button(p, "Bills").click();
  await p.getByRole("searchbox").fill("lotus");
  await p.getByText("Lotus Light House").click();
  await expect(p.getByText("INV-1002", { exact: false })).toBeVisible();
  await button(p, "Close").click();
  await demo(p, "Staff B");
  await expect(p.locator("h1")).toHaveText("Kaveri Hardware");
  await expect(p.getByText("Aster Tools")).toBeVisible();
  await expect(p.getByText("Lotus Light House")).toHaveCount(0);
  await button(p, "Account").click();
  await button(p, "Sign out").click();
  await expect(p.locator("h1")).toHaveText("Sign in");
  await p.reload();
  await expect(p.locator("h1")).toHaveText("Sign in");
});
test("Owner manages Staff and can add an invented profile", async ({
  page: p,
}) => {
  await p.goto("/");
  await demo(p, "Owner A");
  await button(p, "Team").click();
  await button(p, "Activate").click();
  await expect(button(p, "Deactivate")).toHaveCount(2);
  await p
    .locator(".member")
    .filter({ hasText: "Divya" })
    .getByRole("button")
    .click();
  await expect(button(p, "Activate")).toBeVisible();
  await button(p, "Invite member").click();
  await p.getByLabel("Name", { exact: true }).fill("Sample Associate");
  await p.getByLabel("Email").fill("sample@example.invalid");
  await button(p, "Invite").click();
  await expect(p.getByRole("status")).toContainText("Demo profile");
  await button(p, "Team").click();
  await expect(p.getByText("Sample Associate")).toBeVisible();
});
test("Admin test factor, selection, switch and creation", async ({
  page: p,
}) => {
  await p.goto("/");
  await demo(p, "Admin");
  await expect(p.getByRole("status")).toContainText("Demo verification code");
  const code = (await p.getByRole("status").innerText()).match(/\d{6}/)![0];
  await p.getByLabel("Verification code", { exact: true }).fill(code);
  await button(p, "Verify").click();
  await button(p, "Aaroh Electricals").click();
  await expect(p.getByText("Orbit Cables")).toBeVisible();
  await button(p, "Organisations").click();
  await button(p, "Kaveri Hardware").click();
  await expect(p.getByText("Orbit Cables")).toHaveCount(0);
  await expect(p.getByText("Aster Tools")).toBeVisible();
  await button(p, "Organisations").click();
  await button(p, "Create organisation").click();
  await p.getByLabel("Organisation name").fill("Sample Works");
  await button(p, "Create").click();
  await expect(p.locator("h1")).toHaveText("Sample Works");
  await button(p, "Bills").click();
  await expect(p.getByText("No customers yet.")).toBeVisible();
});
test("local server respects authenticated scope and pending verification", async ({
  request: r,
}) => {
  const post = (action: string, data = {}) =>
    r.post("/api/" + action, { data });
  const a = await (await post("init")).json();
  expect(a.customers).toHaveLength(6);
  expect((await post("create", { name: "Sample" })).status()).toBe(403);
  await post("demo", { id: "15" });
  expect((await post("switch", { id: a.org.id })).status()).toBe(403);
});
