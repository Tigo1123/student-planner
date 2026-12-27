import { createHash } from "node:crypto";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";

// The reasons for this design and its known limits are in README.md, "Rate limits".
function limiter(limit, message, options) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: { code: "RATE_LIMITED", message: `${message} Please try again later. This can take up to 15 minutes.` } },
    ...options,
  });
}

// Requires a normalized req.body.email. Hashed so the store holds no plaintext addresses.
const emailKey = req => createHash("sha256").update(req.body.email).digest("hex");

// Backstops, high enough for a campus or website visitors who appear under one address.
export const loginRateLimit = limiter(300, "Too many sign-in attempts.");
export const registerRateLimit = limiter(100, "Too many registration attempts.");
export const forgotPasswordRateLimit = limiter(100, "Too many reset requests.");
export const resetPasswordRateLimit = limiter(100, "Too many reset attempts.");

// Every attempt is counted when it starts and removed unless it ends as a wrong login (401),
// so parallel attempts cannot get past the limit. An attempt whose client disconnects stays counted.
const failedLogins = {
  standardHeaders: false,
  skipSuccessfulRequests: true,
  requestWasSuccessful: (_req, res) => res.statusCode !== 401,
};
export const loginEmailAndIpRateLimit = limiter(10, "Too many sign-in attempts.", {
  ...failedLogins, keyGenerator: req => `${emailKey(req)}|${ipKeyGenerator(req.ip)}`,
});
export const loginEmailRateLimit = limiter(30, "Too many sign-in attempts.", { ...failedLogins, keyGenerator: emailKey });

// Counts every submitted email, so a block says nothing about whether the account exists.
export const forgotPasswordEmailRateLimit = limiter(3, "Too many reset requests.", { standardHeaders: false, keyGenerator: emailKey });

// Requires requireAuth.
export const testNotificationRateLimit = limiter(5, "Too many test notifications.", { keyGenerator: req => req.auth.userId });
export const uploadRateLimit = limiter(20, "Too many photo uploads.", { keyGenerator: req => req.auth.userId });
