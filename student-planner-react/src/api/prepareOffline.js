import { getAcademicCalendar, getAcademicDashboard } from "./academicApi.js";
import { getAssignments } from "./assignmentsApi.js";
import { getCourses } from "./coursesApi.js";
import { getDeadlines } from "./deadlinesApi.js";
import { getExams } from "./examsApi.js";
import { getEvents, getTasks } from "./plannerApi.js";
import { getSchedule } from "./scheduleApi.js";
import { getCurrentUser } from "../auth/authApi.js";
import { toLocalDateKey } from "../utils/dateUtils.js";

// Loads each page's data once, so pages that were not opened yet also work offline.
export async function prepareOffline() {
  const now = new Date();
  const monthStart = toLocalDateKey(new Date(now.getFullYear(), now.getMonth(), 1));
  const monthEnd = toLocalDateKey(new Date(now.getFullYear(), now.getMonth() + 1, 0));
  const today = toLocalDateKey(now);
  const requests = [
    getCurrentUser, // Needed to open the app at all. Signing in clears the copy saved before.
    getTasks, getEvents, getAssignments, getExams, getSchedule,
    () => getCourses("include"), () => getCourses("exclude"),
    () => getDeadlines({ today }), () => getAcademicDashboard(today), () => getAcademicCalendar(monthStart, monthEnd),
  ];
  // One at a time, to leave the connection free for the page in use.
  for (const request of requests) {
    try {
      await request();
    } catch {
      return; // Offline or signed out. The next visit tries again.
    }
  }
}
