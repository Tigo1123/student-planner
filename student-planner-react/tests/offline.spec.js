import { test, expect } from "@playwright/test";

const amina = { id: "a", name: "Amina", email: "a@example.com", onboardingCompleted: true, academicProfile: { goals: [] }, profileImageUrl: null };
const omar = { ...amina, id: "b", name: "Omar", email: "b@example.com" };
const course = { id: "c1", name: "Biology", code: "BIO1", color: "#dc3f45", icon: "book", archivedAt: null };
const dateKey = (days) => new Date(Date.now() + days * 86400000).toLocaleDateString("en-CA");

// `server.user` is who the API thinks is signed in; `server.online` switches the connection.
async function connect(page, server) {
  await page.route("http://127.0.0.1:4000/api/**", route => {
    if (!server.online) return route.abort("internetdisconnected");
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/login") { server.user = omar; return route.fulfill({ json: { user: omar } }); }
    if (path === "/api/auth/logout") { server.user = null; return route.fulfill({ status: 204 }); }
    if (!server.user) return route.fulfill({ status: 401, json: { error: { code: "UNAUTHENTICATED", message: "Authentication is required." } } });
    if (path === "/api/auth/me") return route.fulfill({ json: { user: server.user } });
    if (path === "/api/courses") return route.fulfill({ json: { courses: [course] } });
    if (path === "/api/deadlines") return route.fulfill({ json: server.deadlines ?? { asOf: dateKey(0), groups: { OVERDUE: [], TODAY: [], TOMORROW: [], THIS_WEEK: [], LATER: [] } } });
    return route.fulfill({ json: { reminders: [], assignments: [], exams: [], schedules: [], tasks: [], events: [], items: [] } });
  });
}
const savedCopies = (page) => page.evaluate(async () => (await caches.keys()).includes("student-planner-data-v1"));

test("saved courses open without a connection, and changes explain why they fail", async ({ page }) => {
  const server = { user: amina, online: true };
  await connect(page, server);
  await page.goto("/app/courses");
  await expect(page.getByRole("heading", { name: "Biology" })).toBeVisible();
  await expect(page.locator(".offline-banner")).toHaveCount(0);
  server.online = false;
  await page.reload();
  await expect(page.getByRole("heading", { name: "Biology" })).toBeVisible();
  await expect(page.locator(".offline-banner")).toContainText("You’re offline. Showing your planner as saved");
  await page.getByRole("button", { name: "Add Course" }).click();
  await page.locator("#name").fill("Chemistry");
  await page.locator("#code").fill("CH1");
  await page.getByRole("button", { name: "Add course", exact: true }).last().click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("Unable to reach the Student Planner server.");
  await expect(page.locator("#name")).toHaveValue("Chemistry");
});
test("signing out deletes the saved copies", async ({ page }) => {
  const server = { user: amina, online: true };
  await connect(page, server);
  await page.goto("/app/courses");
  await expect(page.getByRole("heading", { name: "Biology" })).toBeVisible();
  await expect.poll(() => savedCopies(page)).toBe(true);
  await page.getByRole("button", { name: "Open account settings" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Logout" }).click();
  await expect(page).toHaveURL(/\/login$/);
  expect(await savedCopies(page)).toBe(false);
  server.online = false;
  await page.goto("/app/courses");
  await expect(page.getByRole("heading", { name: "Can’t connect to Student Planner" })).toBeVisible();
  await expect(page.getByText("Biology")).toHaveCount(0);
});
test("an ended session deletes the saved copies", async ({ page }) => {
  const server = { user: amina, online: true };
  await connect(page, server);
  await page.goto("/app/courses");
  await expect.poll(() => savedCopies(page)).toBe(true);
  server.user = null;
  await page.reload();
  await expect(page).toHaveURL(/\/login$/);
  await expect.poll(() => savedCopies(page)).toBe(false);
});
test("deadlines saved on an earlier day are grouped for today", async ({ page }) => {
  const item = { id: "t1", type: "TASK", title: "Buy notebook", date: dateKey(-1), completed: false, course: null };
  const server = { user: amina, online: true, deadlines: { asOf: dateKey(-1), groups: { OVERDUE: [], TODAY: [item], TOMORROW: [], THIS_WEEK: [], LATER: [] } } };
  await connect(page, server);
  await page.goto("/app/deadlines");
  await expect(page.locator("#deadline-OVERDUE")).toBeVisible();
  await expect(page.locator("#deadline-TODAY")).toHaveCount(0);
});
