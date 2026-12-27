import { test, expect } from "@playwright/test";

const user = { id: "a", name: "Student", email: "a@example.com", onboardingCompleted: true, academicProfile: { goals: [] }, profileImageUrl: null };
const course = { id: "c1", name: "Biology", code: "BIO1", color: "#dc3f45", icon: "book", archivedAt: null };
const assignments = Array.from({ length: 230 }, (_, index) => ({
  id: `a${index}`, courseId: "c1", course, title: `Task ${index + 1}`, description: null, dueDate: "2030-01-10", priority: "MEDIUM", status: "NOT_STARTED", completed: false,
}));

test("every assignment loads, not only the first 100", async ({ page }) => {
  const offsets = [];
  await page.route("http://127.0.0.1:4000/api/**", route => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/auth/me") return route.fulfill({ json: { user } });
    if (url.pathname === "/api/assignments") {
      const offset = Number(url.searchParams.get("offset") || 0);
      offsets.push(offset);
      // The second page repeats a record, as when one is added between two requests.
      const start = offset ? offset - 1 : 0;
      return route.fulfill({ json: { assignments: assignments.slice(start, start + Number(url.searchParams.get("limit"))) } });
    }
    return route.fulfill({ json: { courses: [course], reminders: [] } });
  });
  await page.goto("/app/assignments");
  await expect(page.locator(".assignments-hero__actions")).toContainText("230 active");
  await expect(page.locator(".assignments-grid > *")).toHaveCount(230);
  expect([...new Set(offsets)]).toEqual([0, 100, 200]);
});
