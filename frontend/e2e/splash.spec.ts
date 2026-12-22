import { expect, test } from "@playwright/test";

test("intro releases the workspace after 2.4 seconds", async ({page}) => {
  await page.goto("/", {waitUntil:"domcontentloaded"});
  const intro = page.getByTestId("brand-intro");
  await expect(intro).toBeVisible();
  await expect(intro).toHaveCSS("animation-duration","2.4s");
  await expect(intro).toBeHidden({ timeout: 3500 });
  await page.locator("#raw-client-message").fill("A cafe site");
  await expect(page.locator("#raw-client-message")).toHaveValue("A cafe site");
});

test("motion preference bypasses the intro", async ({page}) => {
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.goto("/");
  await expect(page.getByTestId("brand-intro")).toBeHidden();
});
