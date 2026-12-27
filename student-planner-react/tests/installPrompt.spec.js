import { test, expect } from "@playwright/test";

async function open(page, standalone) {
  await page.addInitScript(installed => {
    const original = window.matchMedia.bind(window);
    window.matchMedia = query => query === "(display-mode: standalone)" ? { matches: installed } : original(query);
  }, standalone);
  await page.route("http://127.0.0.1:4000/api/**", route => route.fulfill({ status: 401, json: { error: { code: "UNAUTHENTICATED", message: "Authentication is required." } } }));
  await page.goto("/login");
  await expect(page.locator("#login-password")).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event("beforeinstallprompt", { cancelable: true })));
}
const prompt = page => page.getByRole("complementary", { name: "Install Student Planner" });

test("the install prompt appears in a browser tab and goes away once installed", async ({ page }) => {
  await open(page, false);
  await expect(prompt(page)).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event("appinstalled")));
  await expect(prompt(page)).toHaveCount(0);
});
test("the installed app does not offer to install itself", async ({ page }) => {
  await open(page, true);
  await page.waitForTimeout(200);
  await expect(prompt(page)).toHaveCount(0);
});
