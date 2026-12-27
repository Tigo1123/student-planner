import { test, expect } from "@playwright/test";

const message = "Too many attempts of this kind. Please try again later. This can take up to 15 minutes.";
const limited = { status: 429, json: { error: { code: "RATE_LIMITED", message } } };
const pages = [
  ["login", "/login", async page => {
    await page.locator("#login-email").fill("a@example.com");
    await page.locator("#login-password").fill("wrong-password");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
  }],
  ["registration", "/register", async page => {
    await page.locator("#register-name").fill("Student");
    await page.locator("#register-email").fill("a@example.com");
    await page.locator("#register-password").fill("password-123");
    await page.locator("#register-confirm-password").fill("password-123");
    await page.getByRole("button", { name: "Create account" }).click();
  }],
  ["reset link", "/forgot-password", async page => {
    await page.locator("#recovery-email").fill("a@example.com");
    await page.getByRole("button", { name: "Send reset link" }).click();
  }],
  ["new password", `/reset-password?token=${"a".repeat(64)}`, async page => {
    await page.locator("#reset-password").fill("password-123");
    await page.locator("#reset-confirm").fill("password-123");
    await page.getByRole("button", { name: "Reset password" }).click();
  }],
];
async function api(page, reply) {
  await page.route("http://127.0.0.1:4000/api/**", route => route.request().method() === "POST"
    ? route.fulfill(reply)
    : route.fulfill({ status: 401, json: { error: { code: "UNAUTHENTICATED", message: "Authentication is required." } } }));
}
for (const [name, path, submit] of pages) test(`a blocked ${name} says to try again later`, async ({ page }) => {
  await api(page, limited);
  await page.goto(path);
  await submit(page);
  await expect(page.getByRole("alert")).toHaveText(message);
  await expect(page.locator(".auth-submit")).toBeEnabled();
});
test("a block without a readable reply still says to try again later", async ({ page }) => {
  await api(page, { status: 429, contentType: "text/html", body: "<h1>Too many requests</h1>" });
  await page.goto("/login");
  await pages[0][2](page);
  await expect(page.getByRole("alert")).toHaveText("Too many attempts. Please try again later.");
});
