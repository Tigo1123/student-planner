import test from "node:test";
import assert from "node:assert/strict";
import { describeDevice, formatSignInTime, sendWelcomeEmail } from "../src/modules/auth/accountEmails.js";
import { localClock } from "../src/modules/notifications/notifications.service.js";
import { eveningMessage, morningMessage } from "../src/modules/notifications/notifications.messages.js";
import { startNotificationSchedule } from "../src/modules/notifications/notifications.schedule.js";
import { greetingName, signInMessage, welcomeMessage } from "../src/services/email.js";
import { isPushServiceUrl, pushPublicKey } from "../src/services/push.js";

test("a name cannot put a link or markup in an email to someone else", () => {
  assert.equal(greetingName("Amina Osman"), "Amina");
  assert.equal(greetingName("أمينة عثمان"), "أمينة");
  assert.equal(greetingName("https://evil.example/win now"), "https");
  assert.equal(greetingName("<b>"), "b");
  assert.equal(greetingName("123"), "there");
  const { html, text } = welcomeMessage({ name: "evil.example/x <script>", email: "a@example.com" }, "https://planner.example");
  assert(!html.includes("evil.example") && !text.includes("evil.example") && !html.includes("<script"));
  assert(html.includes("https://planner.example/app"));
});
test("the sign-in email names the device, the local time and a way to react", () => {
  const time = formatSignInTime(new Date("2027-01-10T13:05:00Z"), "Africa/Kigali");
  assert.equal(time, "10 January 2027 at 15:05 (Africa/Kigali)");
  const { text } = signInMessage({ name: "Amina", email: "a@example.com" }, { device: describeDevice("Mozilla/5.0 (Windows NT 10.0) Chrome/140 Safari/537 Edg/140"), time }, "https://planner.example");
  assert(text.includes("Edge on Windows") && text.includes(time) && text.includes("https://planner.example/forgot-password"));
});
test("a failing email provider does not break registration or log the address", async (context) => {
  const warn = context.mock.method(console, "warn", () => {});
  await sendWelcomeEmail({ name: "A", email: "secret@example.com" }, { send: async () => { throw new Error("secret@example.com"); } });
  assert.equal(warn.mock.callCount(), 1);
  assert(!JSON.stringify(warn.mock.calls[0].arguments).includes("secret@example.com"));
});
test("only real push services are accepted", () => {
  for (const url of ["https://fcm.googleapis.com/fcm/send/x", "https://web.push.apple.com/x", "https://updates.push.services.mozilla.com/wpush/v2/x", "https://wns2-par02p.notify.windows.com/w/?token=x"]) assert(isPushServiceUrl(url), url);
  for (const url of ["https://localhost/x", "https://169.254.169.254/", "https://fcm.googleapis.com.evil.example/x", "http://fcm.googleapis.com/x", "nonsense"]) assert(!isPushServiceUrl(url), url);
});
test("the push key is a stable, valid public key", () => assert.equal(Buffer.from(pushPublicKey, "base64url").length, 65));
test("the local day and hour follow the person's time zone", () => {
  assert.deepEqual(localClock(new Date("2027-01-10T22:30:00Z"), "Africa/Kigali"), { dateKey: "2027-01-11", hour: 0 });
  assert.deepEqual(localClock(new Date("2027-01-10T22:30:00Z"), null), { dateKey: "2027-01-10", hour: 22 });
});
test("empty days send nothing and long days are shortened", () => {
  assert.equal(morningMessage({ today: [], overdue: [], examsSoon: [] }), null);
  assert.equal(eveningMessage({ tomorrow: [] }), null);
  const tomorrow = Array.from({ length: 6 }, (_, index) => ({ type: "TASK", title: `T${index + 1}` }));
  assert.deepEqual([eveningMessage({ tomorrow }).title, eveningMessage({ tomorrow }).body], ["Tomorrow: 6 tasks", "T1, T2, T3, T4 and 2 more."]);
});
test("the schedule survives a failed run", async (context) => {
  context.mock.method(console, "error", () => {});
  let runs = 0;
  const stop = startNotificationSchedule({ run: async () => { runs += 1; throw new Error("database asleep"); } });
  await new Promise((resolve) => setImmediate(resolve));
  stop();
  assert.equal(runs, 1);
});
