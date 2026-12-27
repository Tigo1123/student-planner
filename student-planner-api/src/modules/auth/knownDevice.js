import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "../../config/env.js";
import { baseCookieOptions } from "../../utils/cookies.js";

// A long-lived cookie marks a browser this user has signed in on. It only decides whether to send the
// sign-in email and gives no access. Each user has their own cookie, so sharing a computer works.
const ONE_YEAR = 365 * 24 * 60 * 60 * 1000;
const mark = (userId) => createHmac("sha256", env.JWT_SECRET).update(`known-device:${userId}`).digest("base64url");
const cookieName = (userId) => `student_planner_device_${mark(userId).slice(0, 10)}`;

export function isKnownDevice(request, userId) {
  const received = Buffer.from(String(request.cookies[cookieName(userId)] ?? ""));
  const expected = Buffer.from(mark(userId));
  return received.length === expected.length && timingSafeEqual(received, expected);
}
export function rememberDevice(response, userId) {
  response.cookie(cookieName(userId), mark(userId), { ...baseCookieOptions(), maxAge: ONE_YEAR });
}
