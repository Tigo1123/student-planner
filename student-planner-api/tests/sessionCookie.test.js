import test from "node:test";
import assert from "node:assert/strict";

Object.assign(process.env, {
  NODE_ENV: "production",
  DATABASE_URL: "postgresql://unused:unused@127.0.0.1:1/unused",
  JWT_SECRET: "test-only-secret-that-is-at-least-32-characters",
  FRONTEND_ORIGIN: "https://planner.example",
  EMAIL_PROVIDER: "resend", EMAIL_FROM: "planner@example.com", RESEND_API_KEY: "test-only",
  AVATAR_STORAGE_PROVIDER: "cloudinary", CLOUDINARY_CLOUD_NAME: "test", CLOUDINARY_API_KEY: "test", CLOUDINARY_API_SECRET: "test",
});
const { setAuthCookie } = await import("../src/utils/cookies.js");

// README.md, "Session cookie" describes these settings. Update both together.
test("the production session cookie is HttpOnly, Secure and SameSite=Lax", () => {
  let options;
  setAuthCookie({ cookie: (_name, _token, value) => { options = value; } }, "token");
  assert.deepEqual(options, { httpOnly: true, sameSite: "lax", secure: true, path: "/", maxAge: 7 * 24 * 60 * 60 * 1000 });
});
