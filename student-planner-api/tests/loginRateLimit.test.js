import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

const ORIGIN = "https://planner.example";
Object.assign(process.env, {
  NODE_ENV: "production",
  DATABASE_URL: "postgresql://unused:unused@127.0.0.1:1/unused",
  JWT_SECRET: "test-only-secret-that-is-at-least-32-characters",
  FRONTEND_ORIGIN: ORIGIN,
  EMAIL_PROVIDER: "resend", EMAIL_FROM: "planner@example.com", RESEND_API_KEY: "test-only",
  AVATAR_STORAGE_PROVIDER: "cloudinary", CLOUDINARY_CLOUD_NAME: "test", CLOUDINARY_API_KEY: "test", CLOUDINARY_API_SECRET: "test",
});
const { prisma } = await import("../src/config/database.js");
const { app } = await import("../src/app.js");
const { loginEmailRateLimit } = await import("../src/middleware/rateLimit.js");

// Limits under test, per 15 minutes.
const EMAIL_AND_IP = 10, EMAIL = 30, LOGIN_IP = 300, REGISTER_IP = 100, RESET_IP = 100, FORGOT_EMAIL = 3, UPLOADS = 20;
const PASSWORD = "correct-password";
const CLOUDFLARE = "104.23.243.76", INTERNAL = "10.29.36.52";
let server, base, id = 0, known, unknown, ip, databaseFails, lookups;

// Accounts whose address starts with "known" exist. No database or real hashing is used here;
// the integration checks cover those.
const users = { updateMany: async () => ({ count: 0 }) };
Object.defineProperty(prisma, "user", { value: users });
users.findUnique = async ({ where }) => {
  lookups++;
  await delay(5);
  if (databaseFails) throw new Error("database unavailable");
  if (where.id) return { id: where.id, sessionVersion: 0 };
  return where.email.startsWith("known") ? { id: where.email, email: where.email, passwordHash: "hash", sessionVersion: 0 } : null;
};
bcrypt.compare = async (password, hash) => { await delay(5); return hash === "hash" && password === PASSWORD; };

before(async () => {
  server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());
beforeEach(() => {
  id++; databaseFails = false; lookups = 0;
  known = `known-${id}@example.com`; unknown = `unknown-${id}@example.com`; ip = `198.51.100.${id}`;
});

async function post(path, body, { from = ip, chain = [from, CLOUDFLARE, INTERNAL], headers = {} } = {}) {
  const response = await fetch(base + path, {
    method: "POST", body: body && JSON.stringify(body),
    headers: { Origin: ORIGIN, ...(body ? { "Content-Type": "application/json" } : {}), "X-Forwarded-For": chain.join(", "), ...headers },
  });
  return { status: response.status, body: await response.json() };
}
const login = (email, password = "wrong", options) => post("/api/auth/login", { email, password }, options);
const statuses = results => results.map(result => result.status);
const count = (results, status) => statuses(results).filter(value => value === status).length;
async function repeat(times, action) {
  const results = [];
  for (let i = 0; i < times; i++) results.push(await action(i));
  return results;
}
const otherIp = i => `203.0.113.${i + 1}`;

test("two emails on one IP have separate limits", async () => {
  assert.equal(count(await repeat(EMAIL_AND_IP, () => login(known)), 401), EMAIL_AND_IP);
  assert.equal((await login(known)).status, 429);
  assert.equal((await login(known, PASSWORD)).status, 429, "a blocked email cannot keep guessing");
  assert.equal((await login(unknown)).status, 401);
  assert.equal((await login(`known-other-${id}@example.com`, PASSWORD)).status, 200);
});
test("one email is limited across changing IPs", async () => {
  assert.equal(count(await repeat(EMAIL, i => login(known, "wrong", { from: otherIp(i) })), 401), EMAIL);
  assert.equal((await login(known, "wrong", { from: otherIp(200) })).status, 429);
  assert.equal((await login(unknown, "wrong", { from: otherIp(200) })).status, 401);
});
test("capitals and spaces in an email do not give extra attempts", async () => {
  const spellings = [known, known.toUpperCase(), ` ${known} `, known.replace("known", "Known")];
  await repeat(EMAIL_AND_IP, i => login(spellings[i % spellings.length]));
  for (const spelling of spellings) assert.equal((await login(spelling)).status, 429);
});
test("parallel attempts cannot get past either limit", async () => {
  const oneIp = await Promise.all(Array.from({ length: 50 }, () => login(known)));
  assert.equal(count(oneIp, 401), EMAIL_AND_IP);
  assert.equal(count(oneIp, 429), 50 - EMAIL_AND_IP);
  const manyIps = await Promise.all(Array.from({ length: 80 }, (_, i) => login(unknown, "wrong", { from: otherIp(i) })));
  assert.equal(count(manyIps, 401), EMAIL);
  assert.equal(count(manyIps, 429), 80 - EMAIL);
});
test("successful logins are not counted", async () => {
  assert.equal(count(await repeat(EMAIL + 5, () => login(known, PASSWORD)), 200), EMAIL + 5);
  assert.equal(count(await repeat(EMAIL_AND_IP - 1, () => login(known)), 401), EMAIL_AND_IP - 1);
  assert.equal((await login(known, PASSWORD)).status, 200);
  assert.equal((await login(known)).status, 401, "a success neither uses nor restores attempts");
  assert.equal((await login(known)).status, 429);
});
test("server errors are not counted as failed logins", async t => {
  t.mock.method(console, "error", () => {});
  databaseFails = true;
  assert.equal(count(await repeat(EMAIL + 5, () => login(known)), 500), EMAIL + 5);
  databaseFails = false;
  assert.equal((await login(known, PASSWORD)).status, 200);
  assert.equal(count(await repeat(EMAIL_AND_IP, () => login(known)), 401), EMAIL_AND_IP);
});
test("attempts blocked by the email limit do not use up the email and IP limit", async () => {
  await repeat(EMAIL, i => login(known, "wrong", { from: otherIp(i) }));
  const blocked = await repeat(EMAIL_AND_IP + 5, () => login(known));
  assert.equal(count(blocked, 429), EMAIL_AND_IP + 5);
  await loginEmailRateLimit.resetKey(createHash("sha256").update(known).digest("hex"));
  assert.equal(count(await repeat(EMAIL_AND_IP, () => login(known)), 401), EMAIL_AND_IP);
});
test("login limits and replies are the same whether or not the account exists", async () => {
  const run = email => repeat(EMAIL_AND_IP + 2, () => login(email));
  const existing = await run(known);
  assert.deepEqual(existing, await run(unknown));
  assert.match(existing.at(-1).body.error.message, /try again later/i);
  lookups = 0;
  await login(known);
  assert.equal(lookups, 0, "a blocked attempt never looks the account up");
});
test("a forged address neither resets the limit nor blocks someone else", async () => {
  const forged = [
    i => [otherIp(i), ip, CLOUDFLARE, INTERNAL],
    i => [otherIp(i), CLOUDFLARE, INTERNAL, ip, CLOUDFLARE, INTERNAL],
    i => [otherIp(i), CLOUDFLARE, CLOUDFLARE, ip, CLOUDFLARE, INTERNAL],
  ];
  const headers = { "True-Client-IP": otherIp(1), "CF-Connecting-IP": otherIp(1), "X-Real-IP": otherIp(1), "X-Forwarded-Host": "planner.example", Forwarded: `for=${otherIp(1)}` };
  await repeat(EMAIL_AND_IP, i => login(known, "wrong", { chain: forged[i % 3](i), headers }));
  for (const chain of forged) assert.equal((await login(known, "wrong", { chain: chain(99), headers })).status, 429);
  assert.equal((await login(known, "wrong", { from: otherIp(0) })).status, 401);
});
test("a forged address does not avoid the email limit on the website path", async () => {
  // Through the static site the API sees a changing Cloudflare address instead of the visitor.
  const viaWebsite = i => ({ chain: [otherIp(i), ip, `104.23.209.${i + 1}`, `104.23.209.${i + 1}`, INTERNAL] });
  assert.equal(count(await repeat(EMAIL, i => login(known, "wrong", viaWebsite(i))), 401), EMAIL);
  assert.equal((await login(known, "wrong", viaWebsite(99))).status, 429);
});
test("a shared campus address allows many people to sign in and register", async () => {
  assert.equal(count(await repeat(LOGIN_IP, i => login(`known-${id}-${i}@example.com`, PASSWORD)), 200), LOGIN_IP);
  assert.equal((await login(known, PASSWORD)).status, 429);
  assert.equal(count(await repeat(REGISTER_IP, () => post("/api/auth/register", {})), 400), REGISTER_IP, "registration is counted separately");
  assert.equal((await post("/api/auth/register", {})).status, 429);
});
test("password reset limits and replies are the same whether or not the account exists", async t => {
  t.mock.method(console, "warn", () => {});
  t.mock.method(globalThis, "fetch", ((original) => (url, options) => String(url).startsWith(base) ? original(url, options) : Promise.resolve({ ok: true }))(globalThis.fetch));
  t.mock.method(users, "updateMany", async ({ where }) => ({ count: where.email?.startsWith("known") ? 1 : 0 }));
  const run = async email => {
    const spellings = [email, email.toUpperCase(), ` ${email} `, email, email];
    const results = await Promise.all(spellings.map(spelling => post("/api/auth/forgot-password", { email: spelling })));
    return results.sort((a, b) => a.status - b.status);
  };
  const [existing, missing] = await Promise.all([run(known), run(unknown)]);
  assert.deepEqual(existing, missing);
  assert.equal(count(existing, 200), FORGOT_EMAIL);
  assert.match(existing.at(-1).body.error.message, /try again later/i);
});
test("many people on one address can reset their passwords", async () => {
  for (const path of ["/api/auth/forgot-password", "/api/auth/reset-password"]) {
    assert.equal(count(await repeat(RESET_IP, () => post(path, {})), 400), RESET_IP);
    assert.equal((await post(path, {})).status, 429);
  }
});
test("photo uploads are limited per user, not per address", async () => {
  const cookie = userId => ({ headers: { Cookie: `student_planner_session=${jwt.sign({ ver: 0 }, process.env.JWT_SECRET, { subject: userId, expiresIn: "1h", issuer: "student-planner-api", audience: "student-planner-web" })}` } });
  const upload = (userId, from) => post("/api/users/me/avatar", null, { ...cookie(userId), from });
  assert.equal(count(await repeat(UPLOADS, i => upload(`a-${id}`, otherIp(i))), 429), 0);
  assert.equal((await upload(`a-${id}`, ip)).status, 429);
  assert.notEqual((await upload(`b-${id}`, ip)).status, 429);
});
