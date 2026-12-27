import { createECDH, hkdfSync } from "node:crypto";
import { sendNotification } from "web-push";
import { env } from "../config/env.js";

// Push services need one stable key pair per site. Deriving it from JWT_SECRET means there is no extra
// secret to configure. Changing JWT_SECRET changes it: browsers then subscribe again on their next visit.
function deriveKeys(secret) {
  for (let attempt = 0; ; attempt += 1) {
    const privateKey = Buffer.from(hkdfSync("sha256", secret, "student-planner", `web-push-vapid-${attempt}`, 32));
    const curve = createECDH("prime256v1");
    try {
      curve.setPrivateKey(privateKey);
    } catch {
      continue; // Almost never: the number is outside the curve's range.
    }
    return { publicKey: curve.getPublicKey("base64url"), privateKey: privateKey.toString("base64url") };
  }
}
const keys = deriveKeys(env.JWT_SECRET);
export const pushPublicKey = keys.publicKey;

// The browser chooses the address, so accept only real push services: the API must not be made to call others.
const PUSH_HOSTS = ["googleapis.com", "google.com", "push.services.mozilla.com", "notify.windows.com", "push.apple.com"];
export function isPushServiceUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.port && !url.username
      && PUSH_HOSTS.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`));
  } catch {
    return false;
  }
}

// Push services ask for a way to reach the sender: an email address or an https page.
const subject = env.EMAIL_FROM ? `mailto:${env.EMAIL_FROM}`
  : env.FRONTEND_ORIGIN.startsWith("https://") ? env.FRONTEND_ORIGIN : "mailto:development@example.com";

// Returns "sent", "gone" (the browser removed its subscription) or "failed".
export async function sendPush({ endpoint, p256dh, auth }, notification) {
  try {
    await sendNotification({ endpoint, keys: { p256dh, auth } }, JSON.stringify(notification), {
      vapidDetails: { subject, ...keys },
      TTL: 12 * 60 * 60, // A phone that stays off longer does not need an old message.
      urgency: "high",
      timeout: 8000,
    });
    return "sent";
  } catch (error) {
    return [404, 410].includes(error?.statusCode) ? "gone" : "failed";
  }
}
