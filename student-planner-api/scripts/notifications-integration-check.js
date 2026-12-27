import assert from "node:assert/strict";
import { createECDH, randomBytes } from "node:crypto";
process.env.EMAIL_PROVIDER = "resend";
process.env.EMAIL_FROM = "planner@example.com";
process.env.RESEND_API_KEY = "test-only-not-a-real-key";
const originalFetch = globalThis.fetch;
const emails = [];
globalThis.fetch = (url, options) => {
  if (url !== "https://api.resend.com/emails") return originalFetch(url, options);
  emails.push(JSON.parse(options.body));
  return Promise.resolve({ ok: true });
};
const { app } = await import("../src/app.js");
const { prisma } = await import("../src/config/database.js");
const { env } = await import("../src/config/env.js");
const { sendPendingNotifications } = await import("../src/modules/notifications/notifications.service.js");
const server = app.listen(0, "127.0.0.1");
await new Promise((resolve) => server.once("listening", resolve));
const base = `http://127.0.0.1:${server.address().port}`;

async function request(method, path, { body, cookie, expected = 200, userAgent } = {}) {
  const response = await fetch(base + path, {
    method,
    headers: { Origin: env.FRONTEND_ORIGIN, ...(body ? { "Content-Type": "application/json" } : {}), ...(cookie ? { Cookie: cookie } : {}), ...(userAgent ? { "User-Agent": userAgent } : {}) },
    body: body && JSON.stringify(body),
  });
  const payload = response.status === 204 ? null : await response.json();
  assert.equal(response.status, expected, `${method} ${path}: ${JSON.stringify(payload)}`);
  return { payload, cookies: response.headers.getSetCookie().map((value) => value.split(";")[0]) };
}
const session = (cookies) => cookies.find((value) => value.startsWith("student_planner_session"));
const device = (cookies) => cookies.find((value) => value.startsWith("student_planner_device"));
const ids = [];
async function register(name) {
  const email = `notify-${crypto.randomUUID()}@example.com`;
  const { payload, cookies } = await request("POST", "/api/auth/register", { body: { name, email, password: "test-password-123" }, expected: 201 });
  ids.push(payload.user.id);
  return { id: payload.user.id, email, cookie: session(cookies), device: device(cookies) };
}
function subscription(host = "fcm.googleapis.com", timeZone = "Africa/Kigali") {
  const curve = createECDH("prime256v1");
  curve.generateKeys();
  return { endpoint: `https://${host}/fcm/send/${crypto.randomUUID()}`, keys: { p256dh: curve.getPublicKey("base64url"), auth: randomBytes(16).toString("base64url") }, timeZone };
}

try {
  // Emails
  const amina = await register("Amina Osman");
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(emails.length, 1);
  assert.deepEqual([emails[0].to, emails[0].subject], [[amina.email], "Welcome to Student Planner"]);
  const credentials = { email: amina.email, password: "test-password-123" };
  await request("POST", "/api/auth/login", { body: credentials, cookie: amina.device });
  assert.equal(emails.length, 1, "A known device must not cause an email");
  await request("POST", "/api/auth/login", { body: { ...credentials, password: "wrong-password" }, expected: 401 });
  assert.equal(emails.length, 1, "A failed sign-in must not cause an email");
  const second = await request("POST", "/api/auth/login", { body: credentials, userAgent: "Mozilla/5.0 (Linux; Android 15) Chrome/140 Mobile Safari/537" });
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(emails.length, 2);
  assert(emails[1].text.includes("Chrome on Android"));
  await request("POST", "/api/auth/login", { body: credentials, cookie: device(second.cookies) });
  const omar = await register("Omar");
  await request("POST", "/api/auth/login", { body: credentials, cookie: omar.device });
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(emails.length, 4, "Another person's device mark must not count");

  // Subscriptions
  const mine = subscription();
  await request("POST", "/api/notifications/subscription", { body: mine, expected: 401 });
  for (const changes of [{ endpoint: "https://127.0.0.1/x" }, { endpoint: "https://evilgoogle.com/x" }, { endpoint: "http://fcm.googleapis.com/x" }, { endpoint: "https://fcm.googleapis.com:8443/x" }, { timeZone: "Moon/Base" }, { keys: { ...mine.keys, auth: "x" } }]) {
    await request("POST", "/api/notifications/subscription", { body: { ...mine, ...changes }, cookie: amina.cookie, expected: 400 });
  }
  await request("POST", "/api/notifications/subscription", { body: mine, cookie: amina.cookie, expected: 204 });

  // Daily summaries, in the person's own time zone (Kigali is UTC+2)
  const course = (await request("POST", "/api/courses", { body: { name: "Databases", code: "CSC304" }, cookie: amina.cookie, expected: 201 })).payload.course;
  const create = (path, body) => request("POST", path, { body, cookie: amina.cookie, expected: 201 });
  await create("/api/tasks", { text: "Buy notebook", date: "2027-03-10", completed: false, category: "General", color: "#64748b" });
  await create("/api/tasks", { text: "Finished task", date: "2027-03-10", completed: true, category: "General", color: "#64748b" });
  await create("/api/events", { text: "Career fair", date: "2027-03-11", completed: false });
  await create("/api/exams", { courseId: course.id, title: "Midterm", examDate: "2027-03-11", startTime: "09:00" });
  await create("/api/exams", { courseId: course.id, title: "Final", examDate: "2027-03-13", startTime: "14:00" });
  const essay = (await create("/api/assignments", { courseId: course.id, title: "Essay", dueDate: "2027-03-08" })).payload.assignment;
  let sent = [];
  const send = async (target, notification) => { sent.push({ endpoint: target.endpoint, ...notification }); return "sent"; };
  const runAt = async (time, sender = send) => { sent = []; await sendPendingNotifications({ now: new Date(time), send: sender }); return sent; };

  assert.equal((await runAt("2027-03-10T04:30:00Z")).length, 0, "06:30 local is too early");
  const [morning, ...extra] = await runAt("2027-03-10T05:05:00Z");
  assert.equal(extra.length, 0);
  assert.equal(morning.endpoint, mine.endpoint);
  assert.equal(morning.title, "Today: 1 task");
  assert.equal(morning.body, "Today: Buy notebook.\nIn 3 days: CSC304 exam: Final at 2:00 PM.\nOverdue: Essay.");
  assert.equal((await runAt("2027-03-10T06:00:00Z")).length, 0, "A summary must be sent once");
  const both = await Promise.all([runAt("2027-03-10T16:10:00Z"), sendPendingNotifications({ now: new Date("2027-03-10T16:10:00Z"), send })]);
  assert(both && sent.length === 1, "Two runs at once must not send twice");
  assert.equal(sent[0].title, "Tomorrow: 1 exam, 1 event");
  assert.equal(sent[0].body, "CSC304 exam: Midterm at 9:00 AM, Career fair.");
  assert.equal((await runAt("2027-04-20T16:10:00Z")).length, 0, "Nothing due means no message");

  // Reminders
  const reminder = (await create("/api/reminders", { entityType: "ASSIGNMENT", entityId: essay.id, remindAt: "2027-04-21T10:00:00.000Z" })).payload.reminder;
  assert.equal((await runAt("2027-04-21T09:59:00Z")).filter((item) => item.title.startsWith("Reminder")).length, 0);
  const due = (await runAt("2027-04-21T10:01:00Z")).filter((item) => item.title.startsWith("Reminder"));
  assert.deepEqual(due.map((item) => [item.title, item.body, item.url]), [["Reminder: Essay", "Assignment · CSC304 · Monday 8 March", "/app/assignments"]]);
  assert.equal((await runAt("2027-04-21T10:02:00Z")).length, 0);
  await request("PATCH", `/api/reminders/${reminder.id}`, { body: { remindAt: "2027-04-21T11:00:00.000Z" }, cookie: amina.cookie });
  assert.equal((await runAt("2027-04-21T11:01:00Z")).length, 1, "A moved reminder is sent again");
  await request("PATCH", `/api/reminders/${reminder.id}`, { body: { remindAt: "2027-04-21T12:00:00.000Z" }, cookie: amina.cookie });
  assert.equal((await runAt("2027-04-23T00:00:00Z")).length, 0, "Reminders older than a day are not sent");

  // One browser belongs to one person, and removed subscriptions are deleted
  await request("POST", "/api/notifications/subscription", { body: mine, cookie: omar.cookie, expected: 204 });
  assert.equal(await prisma.pushSubscription.count({ where: { userId: amina.id } }), 0);
  await request("DELETE", "/api/notifications/subscription", { body: { endpoint: mine.endpoint }, cookie: amina.cookie, expected: 204 });
  assert.equal(await prisma.pushSubscription.count({ where: { userId: omar.id } }), 1, "Only the owner can remove a subscription");
  await request("POST", "/api/tasks", { body: { text: "Call home", date: "2027-05-02", completed: false, category: "General", color: "#64748b" }, cookie: omar.cookie, expected: 201 });
  await runAt("2027-05-02T06:00:00Z", async () => "gone");
  assert.equal(await prisma.pushSubscription.count({ where: { userId: omar.id } }), 0);
  console.log("Notifications integration passed: welcome and sign-in emails, subscriptions, time zones, summaries, reminders, single delivery, cleanup.");
} finally {
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
  await prisma.$disconnect();
  server.close();
}
