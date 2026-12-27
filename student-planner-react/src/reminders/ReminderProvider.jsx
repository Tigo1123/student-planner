import { useCallback, useEffect, useRef, useState } from "react";
import {
  deleteReminder as deleteApi,
  dismissReminder as dismissApi,
  getDueReminders,
  getReminders,
} from "../api/remindersApi.js";
import { useAuth } from "../auth/authContext.js";
import { ReminderContext } from "./reminderContext.js";

const EMPTY = { userId: null, due: [], upcoming: [], error: "" };

export function ReminderProvider({ children }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  // Reminders are stored with their owner, so they are never shown to the next user.
  const [data, setData] = useState(EMPTY);
  const currentUserId = useRef(userId);
  const [panelOpen, setPanelOpen] = useState(false);

  const refresh = useCallback(async () => {
    if (!userId) return;
    const update = (changes) => {
      // Ignore a reply that arrives after the account changed.
      if (currentUserId.current !== userId) return;
      setData((previous) => ({ ...(previous.userId === userId ? previous : EMPTY), ...changes, userId }));
    };
    try {
      const [dueResponse, upcomingResponse] = await Promise.all([
        getDueReminders(),
        getReminders("upcoming"),
      ]);
      update({ due: dueResponse.reminders, upcoming: upcomingResponse.reminders, error: "" });
    } catch (nextError) {
      update({ error: nextError.message });
    }
  }, [userId]);

  useEffect(() => {
    currentUserId.current = userId;
    if (!userId) return undefined;
    const initialRefresh = window.setTimeout(refresh, 0);
    const interval = window.setInterval(refresh, 60000);
    const handleFocus = () => refresh();
    const handleVisibility = () => {
      if (document.visibilityState === "visible") refresh();
    };
    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.clearTimeout(initialRefresh);
      window.clearInterval(interval);
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibility);
      setPanelOpen(false);
    };
  }, [userId, refresh]);

  async function dismiss(id) {
    await dismissApi(id);
    await refresh();
  }
  async function remove(id) {
    await deleteApi(id);
    await refresh();
  }

  const { due, upcoming, error } = data.userId === userId ? data : EMPTY;
  const value = {
    due,
    upcoming,
    error,
    panelOpen,
    setPanelOpen,
    refresh,
    dismiss,
    remove,
  };
  return <ReminderContext.Provider value={value}>{children}</ReminderContext.Provider>;
}
