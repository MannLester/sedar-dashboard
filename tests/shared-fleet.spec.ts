import { test, expect } from "./fixtures";
test("all fleet destinations have useful content", async ({ page }) => {
  for (const [path, heading] of [
    ["documents", "All documents"],
    ["crew", "Crew"],
    ["inventory", "Inventory"],
    ["maintenance", "Maintenance"],
    ["reports", "Reports"],
    ["help", "Help"],
  ]) {
    await page.goto("/" + path);
    await expect(
      page.getByRole("heading", { name: heading, exact: true }).first(),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Coming soon" }),
    ).toHaveCount(0);
  }
  await page.goto("/documents");
  await page
    .getByRole("button", { name: /Fire extinguisher service certificate/ })
    .first()
    .click();
  await expect(page).toHaveURL(/boats\/1\/documents/);
});
test("renewal persists across independent browsers", async ({
  page,
  browser,
  baseURL,
}) => {
  const context = await browser.newContext();
  await context.addCookies(await page.context().cookies());
  const other = await context.newPage();
  await other.goto(baseURL + "/documents?boat=1");
  await other
    .getByRole("button", { name: /Fire extinguisher service certificate/ })
    .click();
  await page.goto("/documents?boat=1");
  await page
    .getByRole("button", { name: /Fire extinguisher service certificate/ })
    .click();
  await page
    .getByRole("button", { name: "I have started the renewal", exact: true })
    .click();
  await expect(page.locator(".notice")).toContainText(/Saved|renewal/i);
  await expect(
    other.getByRole("button", { name: "Renewal started", exact: true }),
  ).toBeVisible({
    timeout: 15000,
  });
  await context.close();
});

test("uploaded certificate is downloadable in another browser", async ({
  page,
  browser,
  baseURL,
}) => {
  await page.goto("/documents?boat=1");
  await page
    .getByRole("button", { name: /Fire extinguisher service certificate/ })
    .click();
  await page
    .getByRole("button", { name: "Upload new copy", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "Upload new copy" });
  await dialog
    .locator("input[type=file]")
    .setInputFiles("public/images/certificate.png");
  await dialog.locator("input[name=number]").fill("SHARED-2026");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toBeHidden();
  const context = await browser.newContext();
  await context.addCookies(await page.context().cookies());
  const other = await context.newPage();
  await other.goto(baseURL + "/documents?boat=1");
  await other
    .getByRole("button", { name: /Fire extinguisher service certificate/ })
    .click();
  const downloadPromise = other.waitForEvent("download");
  await other
    .getByRole("button", { name: "Download copy 1", exact: true })
    .click();
  const download = await downloadPromise;
  expect(await download.failure()).toBeNull();
  await context.close();
});
test("reports export and mobile register remain usable", async ({ page }) => {
  await page.goto("/reports");
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV" }).click();
  expect((await pending).suggestedFilename()).toBe("sedar-fleet-summary.csv");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/documents");
  await expect(
    page.getByRole("heading", { name: "All documents", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
