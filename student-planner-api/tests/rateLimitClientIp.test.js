import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";

// Production settings are what enable proxy handling. No database or provider is contacted:
// an empty login body is rejected by validation after it has been counted by the limiter.
const ORIGIN = "https://planner.example";
Object.assign(process.env, {
  NODE_ENV: "production",
  DATABASE_URL: "postgresql://unused:unused@127.0.0.1:1/unused",
  JWT_SECRET: "test-only-secret-that-is-at-least-32-characters",
  FRONTEND_ORIGIN: ORIGIN,
  EMAIL_PROVIDER: "resend", EMAIL_FROM: "planner@example.com", RESEND_API_KEY: "test-only",
  AVATAR_STORAGE_PROVIDER: "cloudinary", CLOUDINARY_CLOUD_NAME: "test", CLOUDINARY_API_KEY: "test", CLOUDINARY_API_SECRET: "test",
});
const { app } = await import("../src/app.js");
const LIMIT = 300;
const CLOUDFLARE = "104.23.243.76";
const INTERNAL = "10.29.36.52";
let server;
let base;
let subnet = 0;
let client;
let otherClient;
before(async () => {
  server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());
beforeEach(() => { subnet++; client = `198.51.${subnet}.1`; otherClient = `198.51.${subnet}.2`; });

async function attempt(...forwarded) {
  const response = await fetch(`${base}/api/auth/login`, {
    method: "POST", body: "{}",
    headers: { Origin: ORIGIN, "Content-Type": "application/json", "X-Forwarded-For": forwarded.join(", ") },
  });
  await response.arrayBuffer();
  return response.status;
}
async function exhaust(chain) {
  for (let i = 0; i < LIMIT; i++) assert.equal(await attempt(...chain(i)), 400);
}

test("two clients behind the same Render proxies get separate limits", async () => {
  await exhaust(() => [client, CLOUDFLARE, INTERNAL]);
  assert.equal(await attempt(client, CLOUDFLARE, INTERNAL), 429);
  assert.equal(await attempt(otherClient, CLOUDFLARE, INTERNAL), 400);
});
test("one client keeps one limit when Render or Cloudflare use different proxies", async () => {
  await exhaust(i => [client, `104.23.243.${i % 250 + 1}`, `10.29.36.${i % 250 + 1}`]);
  assert.equal(await attempt(client, "172.68.1.1", "10.31.16.61"), 429);
});
test("a spoofed X-Forwarded-For does not bypass the limit", async () => {
  await exhaust(i => [`203.0.113.${i % 250 + 1}`, client, CLOUDFLARE, INTERNAL]);
  assert.equal(await attempt("203.0.113.200", client, CLOUDFLARE, INTERNAL), 429);
  assert.equal(await attempt("203.0.113.201", CLOUDFLARE, INTERNAL, client, CLOUDFLARE, INTERNAL), 429, "forged proxy hops are ignored");
  assert.equal(await attempt("not-an-ip", client, CLOUDFLARE, INTERNAL), 429, "malformed entries are ignored");
});
test("a spoofed address cannot use up another client's limit", async () => {
  await exhaust(() => [otherClient, client, CLOUDFLARE, INTERNAL]);
  assert.equal(await attempt(otherClient, CLOUDFLARE, INTERNAL), 400);
});
test("a client whose own address is in Cloudflare's range (WARP) cannot spoof", async () => {
  const warp = `104.28.${subnet}.1`;
  await exhaust(i => [`203.0.113.${i % 250 + 1}`, warp, CLOUDFLARE, INTERNAL]);
  assert.equal(await attempt("203.0.113.200", warp, CLOUDFLARE, INTERNAL), 429);
});
test("clients stay separate when a second internal and Cloudflare pass is added", async () => {
  const pass = [CLOUDFLARE, INTERNAL];
  await exhaust(() => [client, ...pass, ...pass]);
  assert.equal(await attempt(client, ...pass, ...pass), 429);
  assert.equal(await attempt(otherClient, ...pass, ...pass), 400);
});
