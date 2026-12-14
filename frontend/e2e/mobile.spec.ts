import { expect, test } from "@playwright/test";

test("fits the viewport and supports touch-to-move", async ({ page }) => {
  await page.goto("/");
  const dimensions = await page.evaluate(() => ({ screen: innerWidth, body: document.documentElement.scrollWidth }));
  expect(dimensions.body).toBe(dimensions.screen);
  await page.locator("[data-square='d2']").tap();
  await page.locator("[data-square='d4']").tap();
  await expect(page.getByRole("button", { name: "Move 1, White: d4" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Move 1, Black:/ })).toBeVisible();
});
