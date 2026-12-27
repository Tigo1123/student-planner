import { useSyncExternalStore } from "react";

// Copies of API replies, so the app can show the last saved data without a connection.
// They belong to one signed-in user and are deleted when that session ends.
const CACHE_NAME = "student-planner-data-v1";
const EXCLUDED = ["/api/auth/", "/api/onboarding"];
// These paths differ by date, so only the newest copy is worth keeping.
const LATEST_ONLY = ["/api/academic/dashboard", "/api/deadlines"];

let state = { offline: false, showingSaved: false, savedAt: null };
const listeners = new Set();
let session = 0; // Increases when saved data is cleared, so a late reply is not saved for the next user.

function setState(changes) {
  const next = { ...state, ...changes };
  if (Object.keys(next).every((key) => next[key] === state[key])) return;
  state = next;
  for (const listener of listeners) listener();
}
function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
export function useOfflineState() {
  return useSyncExternalStore(subscribe, () => state);
}

// Storage can be missing (private windows) or full. Offline copies are optional, so failures are ignored.
async function openCache() {
  try {
    return "caches" in globalThis ? await caches.open(CACHE_NAME) : null;
  } catch {
    return null;
  }
}
const isSaveable = (path) => path === "/api/auth/me" || !EXCLUDED.some((prefix) => path.startsWith(prefix));
const pathnameOf = (path) => path.split("?")[0];

export const currentSession = () => session;

export async function saveReply(path, payload, savedSession) {
  setState({ offline: false });
  if (!isSaveable(path)) return;
  const cache = await openCache();
  if (!cache || savedSession !== session) return;
  try {
    if (LATEST_ONLY.includes(pathnameOf(path))) await cache.delete(pathnameOf(path), { ignoreSearch: true });
    await cache.put(path, new Response(JSON.stringify({ payload, savedAt: Date.now() })));
    if (savedSession !== session) await cache.delete(path);
  } catch {
    // Not saved: the app still works online.
  }
}

// Returns the saved reply, or null. Deadlines may come from another day: they are regrouped for today.
export async function readReply(path) {
  setState({ offline: true });
  const cache = await openCache();
  if (!cache) return null;
  try {
    const match = await cache.match(path)
      ?? (pathnameOf(path) === "/api/deadlines" ? await cache.match("/api/deadlines", { ignoreSearch: true }) : undefined);
    if (!match) return null;
    const { payload, savedAt } = await match.json();
    setState({ showingSaved: true, savedAt: Math.min(savedAt, state.savedAt ?? savedAt) });
    return payload;
  } catch {
    return null;
  }
}

export const markOffline = () => setState({ offline: true });
export const markOnline = () => setState({ offline: false });

export async function clearSavedData() {
  session += 1;
  setState({ showingSaved: false, savedAt: null });
  try {
    if ("caches" in globalThis) await caches.delete(CACHE_NAME);
  } catch {
    // Nothing was saved.
  }
}
