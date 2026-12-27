import { sendPendingNotifications } from "./notifications.service.js";

const INTERVAL = 60 * 1000;

// Runs at start and then every minute. A free server sleeps when unused, so .github/workflows/notifications.yml
// wakes it every hour. Everything that became due while it slept is sent at start.
export function startNotificationSchedule({ run = sendPendingNotifications } = {}) {
  let running = false;
  async function tick() {
    if (running) return;
    running = true;
    try {
      await run();
    } catch (error) {
      console.error("Sending notifications failed.", { name: error?.name || "Error" });
    } finally {
      running = false;
    }
  }
  void tick();
  const timer = setInterval(tick, INTERVAL);
  return () => clearInterval(timer);
}
