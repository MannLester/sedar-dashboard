import { test, expect } from "./fixtures";

test("opening a page shows a shell skeleton instead of a blank workspace", async ({ page }) => {
  await page.goto("/boats", { waitUntil: "commit" });

  // The skeleton ships in the initial HTML (the dashboard always renders
  // pre-ready on the server), so the first screen is never a blank canvas,
  // and with no saved preference its rail starts wide like the real shell.
  await expect(page.locator(".shell-skeleton")).toBeVisible();
  await expect(page.locator(".shell-skeleton-rail")).toHaveCSS("flex-basis", "250px");
  await expect(page.locator(".sidebar-reference.sidebar-ready")).toHaveCount(0);

  // Once fleet data arrives the real shell takes over and the skeleton
  // crossfades away instead of cutting to nothing.
  await expect(page.locator(".sidebar-reference.sidebar-ready")).toBeVisible();
  await expect(page.locator(".shell-skeleton")).toHaveCount(0);
  await expect(page.locator('.boat-grid a[href="/boats/1"]')).toBeVisible();
});

test("a saved closed sidebar stays closed behind the skeleton", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("sedar-sidebar-collapsed", "true"));
  await page.goto("/boats", { waitUntil: "commit" });

  // The pre-paint script narrows the rail before hydration, so it is
  // collapsed from the very first frame — no wide flash while the dashboard
  // restores the preference.
  await expect(page.locator(".shell-skeleton")).toBeVisible();
  await expect(page.locator(".shell-skeleton-rail")).toHaveCSS("flex-basis", "52px");

  // The real shell takes over in the same collapsed state.
  await expect(page.locator(".sidebar-reference.sidebar-ready")).toBeVisible();
  await expect(page.locator(".shell-skeleton")).toHaveCount(0);
  await expect(page.locator(".sidebar-reference")).toHaveClass(/sidebar-collapsed/);
});

test("reduced motion keeps the skeleton static while the page loads", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/boats", { waitUntil: "commit" });

  await expect(page.locator(".shell-skeleton")).toBeVisible();
  const shimmer = await page.evaluate(
    () => getComputedStyle(document.querySelector(".sk-block")!).animationName,
  );
  expect(shimmer).toBe("none");
});

test("a failed load shows a retry panel instead of an endless skeleton", async ({ page }) => {
  await page.route("**/*", (route) =>
    route.request().headers()["next-action"]
      ? route.fulfill({ status: 500, contentType: "text/plain", body: "unavailable" })
      : route.continue(),
  );
  await page.goto("/boats", { waitUntil: "commit" });

  await expect(page.locator(".shell-load-error")).toContainText("Unable to load fleet data");
  await expect(page.getByRole("button", { name: "Retry" })).toBeVisible();
  await expect(page.locator(".shell-skeleton")).toHaveCount(0);
});
