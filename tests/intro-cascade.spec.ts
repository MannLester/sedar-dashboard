import { test, expect } from "./fixtures";

test("the navy intro splash appears only at the start of a session", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });

  // First document of the session: the root layout's inline script marks
  // html[data-intro] while the HTML parses, before the first paint.
  await page.goto("/boats", { waitUntil: "commit" });
  await expect(page.locator("html")).toHaveAttribute("data-intro", "1");

  // A reload is still the same session, so the splash must not return.
  await page.reload();
  await expect(page.locator("html")).not.toHaveAttribute("data-intro", "1");

  // Opening a page client-side must not bring it back either.
  await page.waitForSelector(".sidebar-reference.sidebar-ready");
  await page.locator('.boat-grid a[href="/boats/1"]').click();
  await expect(page).toHaveURL(/\/boats\/1$/);
  await expect(page.locator("html")).not.toHaveAttribute("data-intro", "1");
});

test("reduced motion skips the intro splash entirely", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/boats", { waitUntil: "commit" });
  // The head script runs while the HTML parses, well before the shell is
  // ready, so by the time hydration finishes the mark must still be absent.
  await page.waitForSelector(".sidebar-reference.sidebar-ready");
  await expect(page.locator("html")).not.toHaveAttribute("data-intro", "1");
});

test("changing screens replays the cascade instead of the splash", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/boats", { waitUntil: "commit" });
  await page.waitForSelector(".sidebar-reference.sidebar-ready");

  // Remember the current page node so we can prove navigation remounts it.
  await page.evaluate(() => {
    (window as unknown as { cascadeMark?: Node | null }).cascadeMark =
      document.querySelector(".workspace-content > *") ?? null;
  });

  await page.locator('.boat-grid a[href="/boats/1"]').click();
  await expect(page).toHaveURL(/\/boats\/1$/);
  await expect(page.getByRole("heading", { name: "M/TUG Sedar 1", exact: true })).toBeVisible();

  // The splash stays away on the new screen...
  await expect(page.locator("html")).not.toHaveAttribute("data-intro", "1");

  // ...the page content remounted, so its cascade animation replays.
  const { keptNode, remounted } = await page.evaluate(() => {
    const mark = (window as unknown as { cascadeMark?: Node | null }).cascadeMark;
    return {
      keptNode: mark != null,
      remounted: mark !== document.querySelector(".workspace-content > *"),
    };
  });
  expect(keptNode).toBe(true);
  expect(remounted).toBe(true);
  await expect(page.locator(".workspace-content > *").first()).toHaveCSS(
    "animation-name",
    "page-cascade",
  );

  // Reduced motion disables the cascade.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.locator(".workspace-content > *").first()).toHaveCSS(
    "animation-name",
    "none",
  );
});
