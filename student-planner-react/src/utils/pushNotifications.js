import { deleteSubscription, getPushKey, saveSubscription } from "../api/notificationsApi.js";

const isAppleMobile = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isInstalled = () => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

// "on", "off", "blocked", "install" (iPhones allow notifications only for installed apps) or "unsupported".
export async function getNotificationStatus() {
  if (isAppleMobile() && !isInstalled()) return "install";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "unsupported";
  if (Notification.permission === "denied") return "blocked";
  const registration = await navigator.serviceWorker.getRegistration();
  if (!registration) return "unsupported";
  return Notification.permission === "granted" && await registration.pushManager.getSubscription() ? "on" : "off";
}

const fromBase64Url = (value) => Uint8Array.from(atob(value.replaceAll("-", "+").replaceAll("_", "/")), (character) => character.charCodeAt(0));
const sameBytes = (a, b) => a.length === b.length && a.every((byte, index) => byte === b[index]);

async function subscribe() {
  const registration = await navigator.serviceWorker.ready;
  const key = fromBase64Url((await getPushKey()).publicKey);
  let subscription = await registration.pushManager.getSubscription();
  // A subscription made with an old server key no longer receives anything.
  const oldKey = subscription?.options?.applicationServerKey;
  if (oldKey && !sameBytes(new Uint8Array(oldKey), key)) {
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription ??= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const { endpoint, keys } = subscription.toJSON();
  await saveSubscription({ endpoint, keys, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC" });
}

// Must be called from a click: browsers ignore permission requests that a person did not start.
export async function turnOnNotifications() {
  if (await Notification.requestPermission() !== "granted") return getNotificationStatus();
  try {
    await subscribe();
  } catch (error) {
    if (error?.name !== "AbortError" && error?.name !== "NotAllowedError") throw error;
    throw new Error("Your browser could not turn on notifications. In Brave, open Settings, then Privacy and security, turn on “Use Google services for push messaging” and restart the browser.", { cause: error });
  }
  return "on";
}
export async function turnOffNotifications() {
  const registration = await navigator.serviceWorker?.getRegistration();
  const subscription = await registration?.pushManager?.getSubscription();
  if (!subscription) return;
  await deleteSubscription(subscription.endpoint);
  await subscription.unsubscribe();
}

// Keeps an existing subscription on the server up to date with the signed-in person and time zone.
export async function refreshSubscription() {
  try {
    if (await getNotificationStatus() === "on") await subscribe();
  } catch {
    // Offline or refused. The next visit tries again.
  }
}
