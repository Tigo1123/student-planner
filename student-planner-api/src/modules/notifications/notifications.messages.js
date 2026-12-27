const list = (items, limit = 4) => {
  const shown = items.slice(0, limit).join(", ");
  return items.length > limit ? `${shown} and ${items.length - limit} more` : shown;
};
const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

export function formatTime(value) {
  const [hour, minute] = value.split(":").map(Number);
  return `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${hour < 12 ? "AM" : "PM"}`;
}
export function itemLabel(item) {
  const name = item.type === "EXAM" ? `${item.course ? `${item.course} ` : ""}exam: ${item.title}` : item.title;
  return item.startTime ? `${name} at ${formatTime(item.startTime)}` : name;
}
const examsFirst = (items) => [...items].sort((a, b) => (b.type === "EXAM") - (a.type === "EXAM"));
const counts = (items) => [["EXAM", "exam"], ["ASSIGNMENT", "assignment"], ["TASK", "task"], ["EVENT", "event"]]
  .map(([type, word]) => [items.filter((item) => item.type === type).length, word])
  .filter(([count]) => count).map(([count, word]) => plural(count, word)).join(", ");

// Both return null when there is nothing worth interrupting someone for.
export function morningMessage({ today, overdue, examsSoon }) {
  const lines = [];
  if (today.length) lines.push(`Today: ${list(examsFirst(today).map(itemLabel))}.`);
  for (const exam of examsSoon) lines.push(`In ${exam.days} days: ${itemLabel(exam)}.`);
  if (overdue.length) lines.push(`Overdue: ${list(overdue.map((item) => item.title), 2)}.`);
  if (!lines.length) return null;
  const title = today.length ? `Today: ${counts(today)}`
    : examsSoon.length ? `Exam in ${examsSoon[0].days} days` : `${plural(overdue.length, "overdue item")}`;
  return { title, body: lines.join("\n"), url: "/app/deadlines", tag: "daily-morning" };
}
export function eveningMessage({ tomorrow }) {
  if (!tomorrow.length) return null;
  return { title: `Tomorrow: ${counts(tomorrow)}`, body: `${list(examsFirst(tomorrow).map(itemLabel))}.`, url: "/app/deadlines", tag: "daily-evening" };
}
const PAGES = { EXAM: "/app/exams", ASSIGNMENT: "/app/assignments", TASK: "/app", EVENT: "/app" };
const KIND = { EXAM: "Exam", ASSIGNMENT: "Assignment", TASK: "Task", EVENT: "Event" };
export function reminderMessage(id, item) {
  const date = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(item.date);
  return { title: `Reminder: ${item.title}`, body: `${KIND[item.type]}${item.course ? ` · ${item.course}` : ""} · ${date}${item.startTime ? ` at ${formatTime(item.startTime)}` : ""}`, url: PAGES[item.type], tag: `reminder-${id}` };
}
