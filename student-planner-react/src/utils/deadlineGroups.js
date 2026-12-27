import { parseDateKey, toLocalDateKey } from "./dateUtils.js";

// Puts every deadline in its group for `today`, with the same rules as the API's deadlines service.
export function groupDeadlines(data, today) {
  const date = parseDateKey(today);
  const dayAfter = (days) => toLocalDateKey(new Date(date.getFullYear(), date.getMonth(), date.getDate() + days));
  const tomorrow = dayAfter(1);
  const weekEnd = dayAfter(7 - date.getDay());
  const groups = { OVERDUE: [], TODAY: [], TOMORROW: [], THIS_WEEK: [], LATER: [] };
  for (const item of Object.values(data.groups).flat()) {
    if (item.date < today) {
      if (item.type !== "EXAM") groups.OVERDUE.push(item); // A past exam is not overdue work.
    } else if (item.date === today) groups.TODAY.push(item);
    else if (item.date === tomorrow) groups.TOMORROW.push(item);
    else if (item.date <= weekEnd) groups.THIS_WEEK.push(item);
    else groups.LATER.push(item);
  }
  for (const group of Object.values(groups)) group.sort((a, b) => a.date.localeCompare(b.date));
  return { ...data, asOf: today, groups };
}
