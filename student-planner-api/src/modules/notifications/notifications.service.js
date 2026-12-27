import { prisma } from "../../config/database.js";
import { sendPush } from "../../services/push.js";
import { parseDateKey } from "../../utils/date.js";
import { eveningMessage, morningMessage, reminderMessage } from "./notifications.messages.js";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
// Local hours in which each summary may go out. They are wide, because the free server may wake late.
const MORNING = { from: 7, until: 12 };
const EVENING = { from: 18, until: 22 };
const EXAM_NOTICE_DAYS = [3, 7];

export function localClock(now, timeZone) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: timeZone || "UTC", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23",
  }).formatToParts(now).map(({ type, value }) => [type, value]));
  return { dateKey: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) };
}

export async function saveSubscription(userId, { endpoint, keys, timeZone }) {
  const data = { userId, p256dh: keys.p256dh, auth: keys.auth };
  await prisma.$transaction([
    // One browser has one address. If another person signs in there, it becomes theirs.
    prisma.pushSubscription.upsert({ where: { endpoint }, create: { ...data, endpoint }, update: data }),
    prisma.user.update({ where: { id: userId }, data: { timeZone } }),
  ]);
}
export async function removeSubscription(userId, endpoint) {
  await prisma.pushSubscription.deleteMany({ where: { userId, endpoint } });
}

export async function notifyUser(userId, notification, send = sendPush) {
  const subscriptions = await prisma.pushSubscription.findMany({ where: { userId } });
  const results = await Promise.all(subscriptions.map(async (subscription) => {
    const result = await send(subscription, notification);
    if (result === "gone") await prisma.pushSubscription.deleteMany({ where: { id: subscription.id } });
    return result;
  }));
  return results.filter((result) => result === "sent").length;
}

async function loadItems(userId, date, days) {
  const upTo = new Date(date.getTime() + days * DAY);
  const [tasks, events, assignments, exams] = await Promise.all([
    prisma.task.findMany({ where: { userId, completed: false, date: { lte: upTo } }, orderBy: { date: "asc" }, take: 200 }),
    prisma.event.findMany({ where: { userId, completed: false, date: { gte: date, lte: upTo } }, orderBy: { date: "asc" }, take: 200 }),
    prisma.assignment.findMany({ where: { userId, completed: false, dueDate: { lte: upTo } }, include: { course: true }, orderBy: { dueDate: "asc" }, take: 200 }),
    prisma.exam.findMany({ where: { userId, examDate: { gte: date, lte: new Date(date.getTime() + Math.max(...EXAM_NOTICE_DAYS) * DAY) } }, include: { course: true }, orderBy: [{ examDate: "asc" }, { startTime: "asc" }], take: 200 }),
  ]);
  return [
    ...exams.map((item) => ({ type: "EXAM", title: item.title, course: item.course.code, startTime: item.startTime, date: item.examDate })),
    ...assignments.map((item) => ({ type: "ASSIGNMENT", title: item.title, course: item.course.code, date: item.dueDate })),
    ...tasks.map((item) => ({ type: "TASK", title: item.text, date: item.date })),
    ...events.map((item) => ({ type: "EVENT", title: item.text, date: item.date })),
  ].map((item) => ({ ...item, days: Math.round((item.date - date) / DAY) }));
}

// Creating the record first means two servers running at once cannot both send it.
async function claim(userId, key, now) {
  const { count } = await prisma.sentNotification.createMany({ data: [{ userId, key, sentAt: now }], skipDuplicates: true });
  return count === 1;
}

async function sendDailySummary(user, now, send) {
  const { dateKey, hour } = localClock(now, user.timeZone);
  const isMorning = hour >= MORNING.from && hour < MORNING.until;
  const isEvening = hour >= EVENING.from && hour < EVENING.until;
  if (!isMorning && !isEvening) return;
  if (!await claim(user.id, `${isMorning ? "morning" : "evening"}:${dateKey}`, now)) return;
  const items = await loadItems(user.id, parseDateKey(dateKey), 1);
  const message = isMorning
    ? morningMessage({
      today: items.filter((item) => item.days === 0),
      overdue: items.filter((item) => item.days < 0),
      examsSoon: items.filter((item) => item.type === "EXAM" && EXAM_NOTICE_DAYS.includes(item.days)),
    })
    : eveningMessage({ tomorrow: items.filter((item) => item.days === 1) });
  if (message) await notifyUser(user.id, message, send);
}

async function sendDueReminders(now, send) {
  const due = await prisma.reminder.findMany({
    // Older ones stay visible in the app, but a day-old alert would only confuse.
    where: { dismissed: false, notifiedAt: null, remindAt: { lte: now, gt: new Date(now.getTime() - DAY) }, user: { pushSubscriptions: { some: {} } } },
    orderBy: { remindAt: "asc" }, take: 500,
  });
  for (const reminder of due) {
    const { count } = await prisma.reminder.updateMany({ where: { id: reminder.id, notifiedAt: null }, data: { notifiedAt: now } });
    if (!count) continue;
    const item = await loadReminderItem(reminder);
    if (item) await notifyUser(reminder.userId, reminderMessage(reminder.id, item), send);
  }
}
async function loadReminderItem({ userId, entityType, entityId }) {
  const where = { id: entityId, userId };
  if (entityType === "TASK" || entityType === "EVENT") {
    const item = await prisma[entityType.toLowerCase()].findFirst({ where: { ...where, completed: false }, include: { course: true } });
    return item && { type: entityType, title: item.text, date: item.date, course: item.course?.code };
  }
  if (entityType === "ASSIGNMENT") {
    const item = await prisma.assignment.findFirst({ where: { ...where, completed: false }, include: { course: true } });
    return item && { type: entityType, title: item.title, date: item.dueDate, course: item.course.code };
  }
  const item = await prisma.exam.findFirst({ where, include: { course: true } });
  return item && { type: entityType, title: item.title, date: item.examDate, course: item.course.code, startTime: item.startTime };
}

export async function sendPendingNotifications({ now = new Date(), send = sendPush } = {}) {
  await sendDueReminders(now, send);
  const users = await prisma.user.findMany({ where: { pushSubscriptions: { some: {} } }, select: { id: true, timeZone: true } });
  for (const user of users) await sendDailySummary(user, now, send);
  await prisma.sentNotification.deleteMany({ where: { sentAt: { lt: new Date(now.getTime() - 30 * DAY) } } });
}
