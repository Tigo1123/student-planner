import { test, expect } from "@playwright/test";

const user = { id: "a", name: "Student", email: "a@example.com", onboardingCompleted: true, academicProfile: { goals: [] }, profileImageUrl: null };

// Browsers reach real push services, which tests cannot. This stands in for the browser's own objects.
async function open(page, { permission = "default", answer = "granted", testStatus = 204, userAgent } = {}) {
  const calls = [];
  await page.addInitScript(({ permission, answer, userAgent }) => {
    if (userAgent) Object.defineProperty(navigator, "userAgent", { get: () => userAgent });
    let subscription = null;
    const make = () => ({ endpoint: "https://fcm.googleapis.com/fcm/send/abc", options: {}, toJSON: () => ({ endpoint: "https://fcm.googleapis.com/fcm/send/abc", expirationTime: null, keys: { p256dh: "key", auth: "auth" } }), unsubscribe: async () => { subscription = null; return true; } });
    const registration = { pushManager: { getSubscription: async () => subscription, subscribe: async () => { subscription = make(); return subscription; } } };
    Object.defineProperty(navigator, "serviceWorker", { value: { ready: Promise.resolve(registration), getRegistration: async () => registration } });
    window.PushManager = class {};
    window.Notification = class { static permission = permission; static async requestPermission() { this.permission = answer; return answer; } };
  }, { permission, answer, userAgent });
  await page.route("http://127.0.0.1:4000/api/**", route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.startsWith("/api/notifications/") || path === "/api/auth/logout") calls.push(`${request.method()} ${path}`);
    if (path === "/api/auth/me") return route.fulfill({ json: { user } });
    if (path === "/api/notifications/key") return route.fulfill({ json: { publicKey: "AAAA" } });
    if (path === "/api/notifications/test" && testStatus !== 204) return route.fulfill({ status: testStatus, json: { error: { code: "NOTIFICATION_FAILED", message: "The notification could not be sent." } } });
    if (path.startsWith("/api/notifications/") || path === "/api/auth/logout") return route.fulfill({ status: 204 });
    if (path === "/api/academic/dashboard") return route.fulfill({ json: { summary: { tasksDue: 0, assignmentsDue: 0, upcomingExams: 0, classesToday: 0, completionPercentage: 0 } } });
    return route.fulfill({ json: { reminders: [], tasks: [], events: [], items: [], courses: [] } });
  });
  await page.goto("/app");
  return calls;
}
test("the dashboard offers notifications and turns them on", async ({ page }) => {
  const calls = await open(page);
  await page.getByRole("button", { name: "Turn on notifications" }).click();
  await expect(page.getByText("This device will now get your notifications.")).toBeVisible();
  expect(calls).toEqual(["GET /api/notifications/key", "POST /api/notifications/subscription"]);
  await page.getByRole("button", { name: "Open account settings" }).click();
  await page.getByRole("button", { name: "Send a test" }).click();
  await expect(page.getByText("It should appear in a few seconds.")).toBeVisible();
  await page.getByRole("button", { name: "Turn off" }).click();
  await expect(page.getByRole("dialog").getByRole("button", { name: "Turn on notifications" })).toBeVisible();
  expect(calls.slice(-2)).toEqual(["POST /api/notifications/test", "DELETE /api/notifications/subscription"]);
});
test("a refused permission explains how to allow it", async ({ page }) => {
  const calls = await open(page, { answer: "denied" });
  await page.getByRole("button", { name: "Open account settings" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Turn on notifications" }).click();
  await expect(page.getByRole("dialog").getByText("Notifications are blocked for this site.")).toBeVisible();
  expect(calls).toEqual([]);
});
test("the offer can be hidden and stays hidden", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Not now" }).click();
  await page.reload();
  await expect(page.getByText("Upcoming Deadlines")).toBeVisible();
  await expect(page.getByRole("button", { name: "Turn on notifications" })).toHaveCount(0);
});
test("an iPhone is told to install the app first", async ({ page }) => {
  await open(page, { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1" });
  await expect(page.getByText("Add to Home Screen")).toBeVisible();
  await expect(page.getByRole("button", { name: "Turn on notifications" })).toHaveCount(0);
});
test("signing out stops this device's notifications first", async ({ page }) => {
  const calls = await open(page);
  await page.getByRole("button", { name: "Turn on notifications" }).click();
  await expect(page.getByText("This device will now get your notifications.")).toBeVisible();
  await page.getByRole("button", { name: "Open account settings" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Logout" }).click();
  await expect(page).toHaveURL(/\/login$/);
  expect(calls.slice(-2)).toEqual(["DELETE /api/notifications/subscription", "POST /api/auth/logout"]);
});
