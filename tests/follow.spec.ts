import { test, expect } from "@playwright/test";

test("Staff mobile follow-up, undo, notes and Hindi and Marathi previews", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");
  const dialog = page.getByRole("dialog");
  const button = (name: string) =>
    dialog.getByRole("button", { name, exact: true });
  await page.getByText("Lotus Light House", { exact: true }).click();
  await expect(dialog).toContainText("Namaste");
  await expect(dialog).toContainText("INV-1002");
  await button("Simulate WhatsApp").click();
  await expect(button("I did not send")).toBeVisible();
  await button("I did not send").click();
  await expect(button("Simulate WhatsApp")).toBeVisible();
  await button("Called").click();
  await dialog.getByLabel("Call note").fill("Check tomorrow");
  await button("Save outcome").click();
  await expect(dialog).toContainText("Called recorded");
  await button("Next customer").click();
  await expect(dialog).toContainText("नमस्ते");
  await button("Next customer").click();
  await expect(dialog).toContainText("नमस्कार");
  expect(
    await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth),
  ).toBeTruthy();
  await button("Close customer").click();
  await page.getByRole("button", { name: "Calls", exact: true }).click();
  await page.getByText("Saanvi Electricals", { exact: true }).click();
  await expect(dialog).toContainText("STOP recorded");
  await expect(button("Simulate WhatsApp")).toHaveCount(0);
  await expect(button("Copy message")).toHaveCount(0);
});
