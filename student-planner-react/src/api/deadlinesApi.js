import { apiRequest } from "./apiClient.js";
import { groupDeadlines } from "../utils/deadlineGroups.js";

export async function getDeadlines({ today, includeCompleted = false } = {}) {
  const params = new URLSearchParams({ today, includeCompleted: String(includeCompleted) });
  const response = await apiRequest(`/api/deadlines?${params}`);
  // A copy saved on another day still has that day's groups.
  return response.asOf && response.asOf !== today ? groupDeadlines(response, today) : response;
}
