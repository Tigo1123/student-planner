import { apiRequest, apiRequestAll } from "./apiClient.js";
export const getReminders=(state="upcoming")=>apiRequestAll(`/api/reminders?state=${state}`,"reminders");
export const getDueReminders=()=>apiRequestAll("/api/reminders/due?","reminders");
export const createReminder=data=>apiRequest("/api/reminders",{method:"POST",body:JSON.stringify(data)});
export const updateReminder=(id,data)=>apiRequest(`/api/reminders/${id}`,{method:"PATCH",body:JSON.stringify(data)});
export const dismissReminder=id=>updateReminder(id,{dismissed:true});
export const deleteReminder=id=>apiRequest(`/api/reminders/${id}`,{method:"DELETE"});
