import { apiRequest } from "./apiClient.js";

export const getPushKey = () => apiRequest("/api/notifications/key");
export const saveSubscription = (subscription) => apiRequest("/api/notifications/subscription", { method: "POST", body: JSON.stringify(subscription) });
export const deleteSubscription = (endpoint) => apiRequest("/api/notifications/subscription", { method: "DELETE", body: JSON.stringify({ endpoint }) });
export const sendTestNotification = () => apiRequest("/api/notifications/test", { method: "POST" });
