import { test, expect } from "@playwright/test";

const user = { id: "a", name: "Student", email: "a@example.com", onboardingCompleted: true, academicProfile: { goals: [] }, profileImageUrl: null };
const course = { id: "c1", name: "Biology", code: "BIO1", color: "#dc3f45", icon: "book", archivedAt: "2026-12-01T00:00:00.000Z", counts: { assignments: 2, exams: 1, schedules: 0 } };

async function openArchivedCourse(page, restoreReply) {
  await page.route("http://127.0.0.1:4000/api/**", route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") return route.fulfill({ json: { user } });
    if (path === "/api/courses/c1/restore") return route.fulfill(restoreReply);
    if (path === "/api/courses/c1") return route.fulfill({ json: { course } });
    if (path === "/api/courses") return route.fulfill({ json: { courses: [course] } });
    return route.fulfill({ json: { reminders: [] } });
  });
  await page.goto("/app/courses");
  await page.getByLabel("Status").selectOption("archived");
  await page.getByRole("button", { name: "View course" }).click();
  await page.getByRole("button", { name: "Restore course" }).click();
}

test("an archived course can be restored and returns to the active list", async ({ page }) => {
  await openArchivedCourse(page, { json: { course: { ...course, archivedAt: null } } });
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByLabel("Status")).toHaveValue("active");
  await expect(page.getByRole("heading", { name: "Biology" })).toBeVisible();
  await expect(page.locator(".course-status")).toHaveCount(0);
});
test("a failed restore keeps the course archived and says why", async ({ page }) => {
  await openArchivedCourse(page, { status: 500, json: { error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred." } } });
  await expect(page.getByRole("dialog").getByRole("alert")).toHaveText("An unexpected error occurred.");
  await expect(page.getByRole("button", { name: "Restore course" })).toBeEnabled();
});
