import { apiRequest, apiRequestAll } from "./apiClient.js";

export function getAssignments() {
  return apiRequestAll("/api/assignments?sort=due_asc", "assignments");
}
export function getAssignment(assignmentId) {
  return apiRequest(`/api/assignments/${assignmentId}`);
}
export function createAssignment(assignment) {
  return apiRequest("/api/assignments", { method: "POST", body: JSON.stringify(assignment) });
}
export function updateAssignment(assignmentId, updates) {
  return apiRequest(`/api/assignments/${assignmentId}`, { method: "PATCH", body: JSON.stringify(updates) });
}
export function deleteAssignment(assignmentId) {
  return apiRequest(`/api/assignments/${assignmentId}`, { method: "DELETE" });
}
