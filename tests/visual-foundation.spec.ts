import { test, expect } from "@playwright/test";

test("shared visual foundation preserves responsive pages and keyboard focus", async ({
  page,
}) => {
  for (const width of [1440, 768, 390]) {
    await page.setViewportSize({ width, height: 900 });
    for (const route of ["/", "/boats", "/boats/1", "/boats/1/documents"]) {
      await page.goto(route);
      await expect(page.locator("#main-content:visible")).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true);
      await expect(page.locator(".badge:visible").first()).toHaveCSS(
        "border-radius",
        route === "/boats" || route === "/boats/1" ? "999px" : "5px",
      );
    }
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.keyboard.press("Tab");
  const focused = page.locator(":focus");
  await expect(focused).toHaveCSS("outline-style", "solid");
  await expect(focused).toHaveCSS("outline-width", "2px");
  await expect(page.locator("body")).toHaveCSS(
    "background-color",
    "rgb(244, 247, 249)",
  );
});
