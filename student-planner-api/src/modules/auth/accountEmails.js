import { env } from "../../config/env.js";
import { sendEmail, signInMessage, welcomeMessage } from "../../services/email.js";

// Only broad names: exact versions say little to a person and are often wrong.
export function describeDevice(userAgent = "") {
  const browser = /Edg\//.test(userAgent) ? "Edge" : /OPR\//.test(userAgent) ? "Opera" : /Firefox\/|FxiOS/.test(userAgent) ? "Firefox"
    : /Chrome\/|CriOS/.test(userAgent) ? "Chrome" : /Safari\//.test(userAgent) ? "Safari" : "Unknown browser";
  const system = /iPhone|iPad/.test(userAgent) ? "iPhone or iPad" : /Android/.test(userAgent) ? "Android" : /Windows/.test(userAgent) ? "Windows"
    : /Mac OS X/.test(userAgent) ? "Mac" : /Linux/.test(userAgent) ? "Linux" : "unknown system";
  return `${browser} on ${system}`;
}
export function formatSignInTime(date, timeZone) {
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeStyle: "short", timeZone: timeZone || "UTC" }).format(date)
    + (timeZone ? ` (${timeZone})` : " (UTC)");
}

// The account works without these messages, so a failure is only logged, without the address.
async function deliver(kind, buildMessage, send) {
  if (send === sendEmail && env.EMAIL_PROVIDER === "disabled") return; // Development without email.
  try {
    await send(buildMessage());
  } catch {
    console.warn(`${kind} email delivery failed. Check email provider configuration and health.`);
  }
}
export const sendWelcomeEmail = (user, { send = sendEmail } = {}) => deliver("Welcome", () => welcomeMessage(user), send);
export const sendSignInEmail = (user, userAgent, { send = sendEmail, now = new Date() } = {}) =>
  deliver("Sign-in", () => signInMessage(user, { device: describeDevice(userAgent), time: formatSignInTime(now, user.timeZone) }), send);
