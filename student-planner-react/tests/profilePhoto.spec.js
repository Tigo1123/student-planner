import { Buffer } from "node:buffer";
import { test, expect } from "@playwright/test";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const user = { id: "a", name: "Student", email: "a@example.com", onboardingCompleted: true, academicProfile: { goals: ["Stay organized"] }, profileImageUrl: null };
// The avatar endpoints answered without onboardingCompleted and academicProfile.
const partial = ({ id, name, email }, profileImageUrl) => ({ id, name, email, profileImageUrl });

async function openCourses(page, current) {
  const visited = [];
  page.on("framenavigated", frame => visited.push(new URL(frame.url()).pathname));
  await page.route("http://127.0.0.1:4000/api/**", route => {
    const path = new URL(route.request().url()).pathname;
    const method = route.request().method();
    if (path === "/api/auth/me") return route.fulfill({ json: { user: current } });
    if (path === "/api/onboarding") return route.fulfill({ json: { onboardingDraft: {}, onboardingRevision: 1, onboardingCompleted: true } });
    if (path === "/api/users/me/avatar") return route.fulfill({ json: { user: partial(current, method === "DELETE" ? null : "data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA=") } });
    return route.fulfill({ json: { reminders: [], courses: [], schedules: [], items: [], tasks: [], events: [] } });
  });
  await page.goto("/app/courses");
  await page.locator(".profile-header__edit").click();
  return visited;
}
async function expectStillOnCourses(page, visited) {
  // The redirect happens in the render that follows the response, so give it time to show up.
  await page.waitForTimeout(300);
  expect([...new Set(visited)], "must not bounce through onboarding").toEqual(["/app/courses"]);
  await expect(page.getByRole("heading", { name: "My Courses" })).toBeVisible();
}
test("uploading a profile photo stays on the current page", async ({ page }) => {
  const visited = await openCourses(page, user);
  await page.locator("#profile-photo").setInputFiles({ name: "me.png", mimeType: "image/png", buffer: PNG });
  await page.getByRole("button", { name: "Done", exact: true }).click();
  const saved = page.waitForResponse("**/api/users/me/avatar");
  await page.getByRole("button", { name: "Save Changes" }).click();
  await saved;
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expectStillOnCourses(page, visited);
});
test("removing a profile photo stays on the current page with the dialog open", async ({ page }) => {
  const visited = await openCourses(page, { ...user, profileImageUrl: "data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA=" });
  const removed = page.waitForResponse("**/api/users/me/avatar");
  await page.getByRole("button", { name: "Remove Photo" }).click();
  await removed;
  await expectStillOnCourses(page, visited);
  await expect(page.getByRole("dialog")).toBeVisible();
});
