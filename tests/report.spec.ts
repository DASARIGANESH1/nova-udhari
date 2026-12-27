import { test, expect } from "@playwright/test";
test("Owner reviews amounts, saves preferences and prints an organisation-scoped report", async ({
  page,
}) => {
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  await page.goto("/");
  await btn("Demo accounts").click();
  await btn("Owner A").click();
  await btn("Dashboard").click();
  await expect(page.locator(".metrics").first()).toContainText("₹1,31,750");
  await expect(page.locator(".bucket").first()).toContainText("₹1,31,750");
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".workspaceNav")).toBeHidden();
  await page.emulateMedia({ media: "screen" });
  await btn("Settings").click();
  await page.getByLabel("Default credit days").fill("45");
  await btn("Save settings").click();
  await expect(page.getByRole("status")).toContainText("Changes saved");
  await btn("Today").click();
  await btn("Settings").click();
  await expect(page.getByLabel("Default credit days")).toHaveValue("45");
  await expect(btn("Admin")).toHaveCount(0);
});
