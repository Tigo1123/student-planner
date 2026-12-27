import { test, expect } from "@playwright/test";

const user = { id: "a", name: "Student", email: "a@example.com", onboardingCompleted: true };
const unauthenticated = { status: 401, json: { error: { code: "UNAUTHENTICATED", message: "Authentication is required." } } };
// mode: online | network | <status code>
async function api(page, mode = "online") {
  const state = { mode, signedIn: true };
  await page.route("http://127.0.0.1:4000/api/**", route => {
    const path = new URL(route.request().url()).pathname;
    if (state.mode === "network") return route.abort();
    if (typeof state.mode === "number") return route.fulfill({ status: state.mode, json: { error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred." } } });
    if (path === "/api/auth/login") {
      if (state.wrongPassword) return route.fulfill({ status: 401, json: { error: { code: "INVALID_CREDENTIALS", message: "Invalid email or password." } } });
      state.signedIn = true;
      return route.fulfill({ json: { user } });
    }
    if (path === "/api/auth/logout") { state.signedIn = false; return route.fulfill({ status: 204 }); }
    if (path === state.expiresOn) { state.signedIn = false; state.expiresOn = null; }
    if (!state.signedIn) return route.fulfill(unauthenticated);
    if (path === "/api/auth/me") return route.fulfill({ json: { user } });
    return route.fulfill({ json: { reminders: [], courses: [], schedules: [], items: [], tasks: [], events: [], assignments: [], exams: [] } });
  });
  return state;
}
const offline = page => page.getByRole("heading", { name: "Can’t connect to Student Planner" });
const expired = page => page.getByText("Your session has expired. Sign in again to continue.");

for (const mode of ["network", 500, 503]) for (const path of ["/app/courses", "/login"]) {
  test(`${mode} error on ${path} offers retry instead of signing out`, async ({ page }) => {
    const state = await api(page, mode);
    await page.goto(path);
    await expect(offline(page)).toBeVisible();
    await expect(page.locator("#login-password")).toHaveCount(0);
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(offline(page)).toBeVisible();
    state.mode = "online";
    await page.getByRole("button", { name: "Try again" }).click();
    if (path === "/login") await expect(page).toHaveURL(/\/app$/);
    else await expect(page.getByRole("heading", { name: "My Courses" })).toBeVisible();
  });
}
test("a signed-out visitor sees login without an expiry message", async ({ page }) => {
  const state = await api(page);
  state.signedIn = false;
  await page.goto("/app/courses");
  await expect(page.locator("#login-password")).toBeVisible();
  await expect(expired(page)).toHaveCount(0);
});
test("an expired session explains itself and returns to the same page after login", async ({ page }) => {
  const state = await api(page);
  await page.goto("/app/courses");
  await expect(page.getByRole("heading", { name: "My Courses" })).toBeVisible();
  // Background requests also detect expiry; pin it to one request to keep this deterministic.
  state.expiresOn = "/api/exams";
  await page.getByRole("link", { name: "Exams", exact: true }).first().click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(expired(page)).toBeVisible();
  // A wrong password is a 401 too, but it is not an expired session.
  state.wrongPassword = true;
  await page.getByLabel("Email", { exact: true }).fill("a@example.com");
  await page.getByLabel("Password", { exact: true }).fill("password123");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText("Invalid email or password.");
  state.wrongPassword = false;
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/app\/exams$/);
  await expect(page.getByRole("heading", { name: "Exams", exact: true })).toBeVisible();
});
test("a server error while signed in keeps the session", async ({ page }) => {
  const state = await api(page);
  await page.goto("/app/courses");
  await expect(page.getByRole("heading", { name: "My Courses" })).toBeVisible();
  state.mode = 503;
  await page.getByRole("link", { name: "Exams", exact: true }).first().click();
  await expect(page.getByRole("heading", { name: "Exams could not be loaded." })).toBeVisible();
  await expect(page).toHaveURL(/\/app\/exams$/);
  state.mode = "online";
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "Add your first exam" })).toBeVisible();
});
test("signing out does not show an expiry message", async ({ page }) => {
  await api(page);
  await page.goto("/app/courses");
  await page.getByRole("button", { name: "Open account settings" }).click();
  await page.getByRole("button", { name: /log ?out|sign out/i }).last().click();
  await expect(page.locator("#login-password")).toBeVisible();
  await expect(expired(page)).toHaveCount(0);
});
