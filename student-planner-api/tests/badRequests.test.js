import test, { after, before } from "node:test";
import assert from "node:assert/strict";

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
let server, base;
before(async () => {
  server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const cases = {
  "broken JSON": [{ body: '{"email": ' }, 400, "INVALID_REQUEST"],
  "JSON that is not an object": [{ body: '"text"' }, 400, "INVALID_REQUEST"],
  "a body that is not valid gzip": [{ body: "not gzip", headers: { "Content-Encoding": "gzip" } }, 400, "INVALID_REQUEST"],
  "a null character PostgreSQL cannot store": [{ path: "/api/auth/register", body: JSON.stringify({ name: "A\0B", email: "a@example.com", password: "password-123" }) }, 400, "INVALID_REQUEST"],
  "a body over the 256 KB limit": [{ body: JSON.stringify({ email: "a".repeat(300 * 1024) }) }, 413, "REQUEST_TOO_LARGE"],
  "an unsupported character set": [{ body: "{}", headers: { "Content-Type": "application/json; charset=nope" } }, 415, "UNSUPPORTED_REQUEST"],
  "an unsupported encoding": [{ body: "{}", headers: { "Content-Encoding": "nope" } }, 415, "UNSUPPORTED_REQUEST"],
  "a badly encoded address": [{ method: "GET", path: "/api/users/avatars/%E0%A4%A" }, 400, "INVALID_REQUEST"],
};
for (const [name, [{ method = "POST", path = "/api/auth/login", body, headers }, status, code]] of Object.entries(cases)) {
  test(`${name} returns ${status}`, async t => {
    const log = t.mock.method(console, "error", () => {});
    const response = await fetch(base + path, { method, body, headers: { Origin: ORIGIN, "Content-Type": "application/json", ...headers } });
    const payload = await response.json();
    assert.equal(response.status, status);
    assert.equal(payload.error.code, code);
    assert.deepEqual(Object.keys(payload.error).sort(), ["code", "message"]);
    assert.equal(log.mock.callCount(), 0, "a client mistake is not logged as a server error");
  });
}
test("an unexpected error with a status code is still a 500", async t => {
  t.mock.method(console, "error", () => {});
  const { errorHandler } = await import("../src/middleware/errorHandler.js");
  const sent = {};
  const response = { status(value) { sent.status = value; return this; }, json(value) { sent.body = value; } };
  errorHandler(Object.assign(new Error("secret detail"), { status: 404, type: "provider.failure" }), { method: "GET", path: "/" }, response, () => {});
  assert.equal(sent.status, 500);
  assert(!JSON.stringify(sent.body).includes("secret detail"));
});
