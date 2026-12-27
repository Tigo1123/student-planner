import { test, expect } from "@playwright/test";

const invalid = (...messages) => ({ status: 400, json: { error: { code: "VALIDATION_ERROR", message: "Please correct the highlighted fields.", details: messages.map(message => ({ field: "email", message })) } } });

async function signInWith(page, reply) {
  await page.route("http://127.0.0.1:4000/api/**", route => route.request().method() === "POST"
    ? route.fulfill(reply)
    : route.fulfill({ status: 401, json: { error: { code: "UNAUTHENTICATED", message: "Authentication is required." } } }));
  await page.goto("/login");
  await page.locator("#login-email").fill("not-an-email");
  await page.locator("#login-password").fill("password-123");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}
test("a rejected form says exactly what is wrong", async ({ page }) => {
  await signInWith(page, invalid("Enter a valid email address."));
  await expect(page.getByRole("alert")).toHaveText("Enter a valid email address.");
});
test("repeated reasons are shown once", async ({ page }) => {
  await signInWith(page, invalid("Enter a valid email address.", "Enter a valid email address.", "Password is required."));
  await expect(page.getByRole("alert")).toHaveText("Enter a valid email address. Password is required.");
});
test("the general message is kept when there are no details", async ({ page }) => {
  await signInWith(page, invalid());
  await expect(page.getByRole("alert")).toHaveText("Please correct the highlighted fields.");
});
