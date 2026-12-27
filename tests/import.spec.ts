import { test, expect } from "@playwright/test";
import * as XLSX from "xlsx";
import { readFileSync } from "node:fs";

test("Mobile sample import, rejection download, retry, consent and permanent STOP", async ({
  page,
}) => {
  test.setTimeout(95000);
  await page.setViewportSize({ width: 360, height: 800 });
  const action = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  page.on("dialog", (d) => d.accept());
  await page.goto("/");
  await action("Demo accounts");
  await action("Admin");
  await expect(page.getByRole("status")).toContainText("Demo verification code");
  const code = (await page.getByRole("status").innerText()).match(/\d{6}/)![0];
  await page.getByLabel("Verification code").fill(code);
  await action("Verify");
  await action("Create organisation");
  await page.getByLabel("Organisation name").fill("Sample Import Lab");
  await action("Create");
  await action("Import");
  const file = page.locator("input[type=file]");
  const start = Date.now();
  await file.setInputFiles("samples/Nova_Demo.xlsx");
  await action("Validate and preview");
  await expect(
    page.getByText("Preview only. 1995 accepted · 5 rejected"),
  ).toBeVisible({ timeout: 25000 });
  await expect(page.getByText("Invalid mobile number")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    360,
  );
  await action("Confirm import");
  await expect(
    page.getByText("Import complete. 1995 accepted · 5 rejected"),
  ).toBeVisible({ timeout: 25000 });
  const elapsed = Date.now() - start;
  console.log(
    "Local sample file selection through successful import (ms)",
    elapsed,
  );
  expect.soft(elapsed).toBeLessThan(30000);
  const download = page.waitForEvent("download");
  await action("Download rejected rows");
  const bytes = readFileSync(await (await download).path());
  const workbook = XLSX.read(bytes, { type: "buffer" });
  const records = XLSX.utils.sheet_to_json<string[]>(workbook.Sheets.Rejected, {
    header: 1,
  });
  expect(records).toHaveLength(6);
  expect(records[1]).toContain("31-02-2026");
  expect(records[1]).toContain("Invalid invoice date");
  await file.setInputFiles("samples/Nova_Demo.xlsx");
  await action("Validate and preview");
  await expect(page.getByText(/Already imported/)).toBeVisible();
  await action("Contacts");
  await page.getByRole("searchbox").fill("Demo Lotus Supply");
  await page.locator(".nu-line").first().click();
  await page.getByText("Record consent", { exact: true }).click();
  await page.getByLabel("Consent date").fill("2025-05-01");
  await page.getByLabel("Consent source").fill("Example form");
  await action("Save consent");
  await expect(page.getByText(/Recorded 2025-05-01/)).toBeVisible();
  await action("Record permanent STOP");
  await expect(page.getByText(/Messaging permanently stopped/)).toBeVisible();
  await page.locator(".nu-back").click();
  await page.getByRole("searchbox").fill("Demo Lotus Supplies");
  await page.locator(".nu-line").first().click();
  await expect(page.getByText(/Messaging permanently stopped/)).toBeVisible();
});
