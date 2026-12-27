import { test, expect } from "@playwright/test";

const users = {
  a: { id: "a", name: "Student A", email: "a@example.com", onboardingCompleted: true },
  b: { id: "b", name: "Student B", email: "b@example.com", onboardingCompleted: true },
};
const reminder = owner => ({ id: `r-${owner}`, entityType: "TASK", entityId: `t-${owner}`, remindAt: "2026-01-01T09:00:00.000Z", entity: { title: `Private reminder of ${owner}` } });

async function api(page) {
  // hold[user]: that user's reminder requests wait for release[user]().
  const state = { current: "a", hold: {}, release: {}, waiting: {} };
  await page.route("http://127.0.0.1:4000/api/**", async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/logout") { state.current = null; return route.fulfill({ status: 204 }); }
    if (path === "/api/auth/login") { state.current = "b"; return route.fulfill({ json: { user: users.b } }); }
    const owner = state.current;
    if (!owner) return route.fulfill({ status: 401, json: { error: { code: "UNAUTHENTICATED", message: "Authentication is required." } } });
    if (path === "/api/auth/me") return route.fulfill({ json: { user: users[owner] } });
    if (path.startsWith("/api/reminders")) {
      if (state.hold[owner]) { state.waiting[owner] = true; await state.hold[owner]; }
      return route.fulfill({ json: { reminders: path.endsWith("/due") ? [reminder(owner)] : [] } });
    }
    return route.fulfill({ json: { reminders: [], courses: [], schedules: [], items: [], tasks: [], events: [], assignments: [], exams: [] } });
  });
  state.block = owner => { state.hold[owner] = new Promise(resolve => { state.release[owner] = () => { state.hold[owner] = null; resolve(); }; }); };
  return state;
}
async function switchToB(page) {
  await page.getByRole("button", { name: "Open account settings" }).click();
  await page.getByRole("button", { name: "Logout" }).click();
  await page.getByLabel("Email", { exact: true }).fill("b@example.com");
  await page.getByLabel("Password", { exact: true }).fill("password123");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("button", { name: "Open account settings" })).toBeVisible();
}
const due = page => page.getByRole("button", { name: "1 reminders due" });

test("the previous user's reminders are not shown while the next user's load", async ({ page }) => {
  const state = await api(page);
  await page.goto("/app/courses");
  await expect(due(page)).toBeVisible();
  state.block("b");
  await switchToB(page);
  await expect.poll(() => state.waiting.b).toBe(true);
  await expect(page.getByRole("button", { name: "No reminders due. Open reminders" })).toBeVisible();
  await page.getByRole("button", { name: "No reminders due. Open reminders" }).click();
  await expect(page.getByText("Private reminder of a")).toHaveCount(0);
  state.release.b();
  await expect(page.getByText("Private reminder of b")).toBeVisible();
});
test("a late reply for the previous user does not replace the next user's reminders", async ({ page }) => {
  const state = await api(page);
  state.block("a");
  await page.goto("/app/courses");
  await expect.poll(() => state.waiting.a).toBe(true);
  await switchToB(page);
  await due(page).click();
  await expect(page.getByText("Private reminder of b")).toBeVisible();
  const late = page.waitForResponse("**/api/reminders/due*");
  state.release.a();
  await late;
  await page.waitForTimeout(300);
  await expect(page.getByText("Private reminder of a")).toHaveCount(0);
  await expect(page.getByText("Private reminder of b")).toBeVisible();
});
