import { useEffect, useState } from "react";
import { sendTestNotification } from "../api/notificationsApi.js";
import { getNotificationStatus, turnOffNotifications, turnOnNotifications } from "../utils/pushNotifications.js";

const HELP = {
  on: "You get a summary each morning and evening, and your own reminders when they are due.",
  off: "Get your deadlines, exams, tasks and events on this device, even when the planner is closed.",
  blocked: "Notifications are blocked for this site. Allow them in your browser’s site settings, then open this page again.",
  install: "On iPhone and iPad, install the app first: tap Share, then “Add to Home Screen”. Open it from there and turn on notifications.",
  unsupported: "This browser can’t show notifications. Try Chrome, Edge, Firefox or Safari.",
};

function BellIcon() {
  return <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0" /></svg>;
}

// `prompt` is the dashboard card. It shows only while there is something to turn on.
function NotificationSettings({ prompt = false }) {
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [hidden, setHidden] = useState(() => prompt && readHidden());

  useEffect(() => {
    let active = true;
    getNotificationStatus().then((next) => { if (active) setStatus(next); }, () => { if (active) setStatus("unsupported"); });
    return () => { active = false; };
  }, []);

  async function run(action, success) {
    setBusy(true); setError(""); setMessage("");
    try {
      const next = await action();
      setStatus(next ?? await getNotificationStatus());
      if (success && next !== "off" && next !== "blocked") setMessage(success);
    } catch (nextError) {
      setError(nextError.message);
    } finally {
      setBusy(false);
    }
  }
  function hide() {
    setHidden(true);
    try { localStorage.setItem(HIDDEN_KEY, "1"); } catch { /* It will show again next time. */ }
  }

  if (!status || hidden) return null;
  if (prompt && !["off", "install"].includes(status) && !message) return null;

  return <section className={`notification-settings${prompt ? " notification-settings--prompt" : ""}`} aria-labelledby={prompt ? "notification-prompt-title" : "notification-settings-title"}>
    <span className="notification-settings__icon"><BellIcon /></span>
    <div>
      <h2 id={prompt ? "notification-prompt-title" : "notification-settings-title"}>{prompt && status !== "on" ? "Never miss a deadline" : `Notifications${status === "on" ? " are on" : ""}`}</h2>
      <p>{HELP[status]}</p>
      {message && <p className="notification-settings__message" role="status">{message}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="notification-settings__actions">
        {status === "off" && <button className="primary-button" type="button" disabled={busy} onClick={() => run(turnOnNotifications, "Done. This device will now get your notifications.")}>{busy ? "Turning on…" : "Turn on notifications"}</button>}
        {status === "on" && !prompt && <>
          <button className="outline-button" type="button" disabled={busy} onClick={() => run(async () => { await sendTestNotification(); return "on"; }, "Sent. It should appear in a few seconds.")}>Send a test</button>
          <button className="outline-button" type="button" disabled={busy} onClick={() => run(async () => { await turnOffNotifications(); return "off"; })}>Turn off</button>
        </>}
        {prompt && status !== "on" && <button className="outline-button" type="button" onClick={hide}>Not now</button>}
      </div>
    </div>
  </section>;
}

const HIDDEN_KEY = "studentPlanner.notificationPromptHidden";
function readHidden() {
  try { return localStorage.getItem(HIDDEN_KEY) === "1"; } catch { return false; }
}
export default NotificationSettings;
