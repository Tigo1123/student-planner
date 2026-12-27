import { test, expect } from "@playwright/test";
import { findNextClass } from "../src/utils/scheduleUtils.js";

const user = { id: "a", name: "Student", email: "a@example.com", onboardingCompleted: true, academicProfile: { goals: [] }, profileImageUrl: null };
const course = { id: "c1", name: "Biology", code: "BIO1", color: "#dc3f45", icon: "book", archivedAt: null };

for (const width of [320, 390, 820, 1024, 1280, 1440]) {
  test(`the dashboard calendar is complete and nothing overflows at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.route("http://127.0.0.1:4000/api/**", route => {
      const path = new URL(route.request().url()).pathname;
      if (path === "/api/auth/me") return route.fulfill({ json: { user } });
      if (path === "/api/academic/dashboard") return route.fulfill({ json: { summary: { tasksDue: 0, assignmentsDue: 1, upcomingExams: 0, classesToday: 2, completionPercentage: 0 } } });
      return route.fulfill({ json: { reminders: [], tasks: [], events: [], items: [], courses: [course] } });
    });
    await page.goto("/app");
    await expect(page.getByText("You have 1 assignment due and 2 classes today.")).toBeVisible();
    const panel = await page.locator(".calendar-panel").boundingBox();
    const next = await page.getByRole("button", { name: "Next month" }).boundingBox();
    expect(next.x + next.width).toBeLessThanOrEqual(panel.x + panel.width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });
}
test("the next class is named by its calendar day, not by hours away", () => {
  const monday = { id: "1", dayOfWeek: "MONDAY", startTime: "09:00", endTime: "10:00", course };
  const sundayAfternoon = new Date(2026, 11, 27, 16, 30);
  expect(findNextClass([monday], sundayAfternoon).dayOffset).toBe(1);
  expect(findNextClass([monday], new Date(2026, 11, 28, 8, 0)).dayOffset).toBe(0);
  expect(findNextClass([monday], new Date(2026, 11, 28, 9, 30)).dayOffset).toBe(7);
});
