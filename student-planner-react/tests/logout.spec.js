import { test, expect } from "@playwright/test";

const user = { id: "a", name: "Student", email: "a@example.com", onboardingCompleted: true };
const task = { id: "t1", text: "Read chapter 4", completed: false, category: "Study", color: "#64748b" };

async function api(page) {
  const state = { signedIn: true, logout: "fail" };
  await page.route("http://127.0.0.1:4000/api/**", route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/logout") {
      if (state.logout === "network") return route.abort();
      if (state.logout === "fail") return route.fulfill({ status: 500, json: { error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred." } } });
      state.signedIn = false;
      return route.fulfill({ status: 204 });
    }
    if (!state.signedIn) return route.fulfill({ status: 401, json: { error: { code: "UNAUTHENTICATED", message: "Authentication is required." } } });
    if (path === "/api/auth/me") return route.fulfill({ json: { user } });
    if (path === "/api/tasks") return route.fulfill({ json: { tasks: [{ ...task, date: new Date().toLocaleDateString("en-CA") }] } });
    return route.fulfill({ json: { reminders: [], courses: [], schedules: [], items: [], events: [], assignments: [], exams: [] } });
  });
  return state;
}
const stillSignedIn = "Could not sign you out. You are still signed in. Check your connection and try again.";

for (const failure of ["fail", "network"]) test(`a logout that fails (${failure}) keeps the user signed in and says so`, async ({ page }) => {
  const state = await api(page);
  state.logout = failure;
  await page.goto("/app/courses");
  await page.getByRole("button", { name: "Open account settings" }).click();
  await page.getByRole("button", { name: "Logout" }).click();
  await expect(page.getByRole("alert")).toHaveText(stillSignedIn);
  await expect(page).toHaveURL(/\/app\/courses$/);
  state.logout = "ok";
  await page.getByRole("button", { name: "Logout" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/app/courses");
  await expect(page).toHaveURL(/\/login$/);
});
test("a failed logout from the mobile menu says the user is still signed in", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await api(page);
  await page.goto("/app/courses");
  await page.getByRole("button", { name: "More" }).click();
  await page.getByRole("button", { name: "Logout" }).click();
  await expect(page.getByRole("alert")).toHaveText(stillSignedIn);
  await expect(page).toHaveURL(/\/app\/courses$/);
});
test("a failed logout keeps the planner's tasks on screen", async ({ page }) => {
  await api(page);
  await page.goto("/app");
  await expect(page.getByText(task.text).first()).toBeAttached();
  await page.getByRole("button", { name: "Open account settings" }).click();
  await page.getByRole("button", { name: "Logout" }).click();
  await expect(page.getByRole("alert")).toHaveText(stillSignedIn);
  await expect(page.getByText(task.text).first()).toBeAttached();
});
