import { parseDateKey, toDateKey } from "../../utils/date.js";

const MAX_ITEMS = 6;
// Overdue work may not push upcoming work off the dashboard.
const MAX_OVERDUE_WITH_UPCOMING = 3;
const DAYS_AHEAD = 7;

/** The last date shown on the dashboard. Counted from today, so no weekday has a blind spot. */
export function dashboardHorizon(today) {
  const date = parseDateKey(today);
  date.setUTCDate(date.getUTCDate() + DAYS_AHEAD);
  return toDateKey(date);
}

/** Picks overdue items, then those due from today to the horizon. `items` must be sorted by date. */
export function selectDashboardDeadlines(items, today) {
  const horizon = dashboardHorizon(today);
  const overdue = items.filter(item => item.date < today);
  const upcoming = items.filter(item => item.date >= today && item.date <= horizon);
  return [...overdue.slice(0, upcoming.length ? MAX_OVERDUE_WITH_UPCOMING : MAX_ITEMS), ...upcoming].slice(0, MAX_ITEMS);
}
