import { apiRequest, apiRequestAll } from "./apiClient.js";

export const getExams = () => apiRequestAll("/api/exams?", "exams");
export const getExam = (id) => apiRequest(`/api/exams/${id}`);
export const createExam = (exam) => apiRequest("/api/exams", { method: "POST", body: JSON.stringify(exam) });
export const updateExam = (id, updates) => apiRequest(`/api/exams/${id}`, { method: "PATCH", body: JSON.stringify(updates) });
export const deleteExam = (id) => apiRequest(`/api/exams/${id}`, { method: "DELETE" });
