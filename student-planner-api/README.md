# Student Planner API

## Local setup

1. Copy `.env.example` to `.env` and set a PostgreSQL connection and a strong JWT secret.
   Set `DIRECT_URL` to the same value as `DATABASE_URL` for a local database.
2. Install dependencies with `npm install`.
3. Generate Prisma Client with `npm run prisma:generate`.
4. Apply the included migrations with `npm run prisma:migrate`.
5. Start the API with `npm run dev`.

Profile photos use an avatar-storage abstraction. Local development defaults to
an in-memory adapter, which is intentionally non-persistent and must never be
used in production. To exercise durable uploads locally, set
`AVATAR_STORAGE_PROVIDER=cloudinary` and provide `CLOUDINARY_CLOUD_NAME`,
`CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET`. Uploads are held in memory,
normalized to a 512×512 WebP image, and sent directly to Cloudinary; they are
never written to the API filesystem.

The frontend origin must match `FRONTEND_ORIGIN`. Authentication uses an HttpOnly cookie. Tasks and events are stored in PostgreSQL and every planner query is scoped to the authenticated user.

After an authenticated user confirms the prompt, legacy `planner_tasks` and
`planner_events` data can be imported once from that browser. PostgreSQL is the
primary planner store after migration.

### Session cookie

The session cookie is HttpOnly and `SameSite=Lax`, and also Secure in production. Browsers do not
send a Lax cookie with requests to another site, and two `onrender.com` subdomains are different
sites. In production the browser must therefore call the API through the frontend's own address,
which forwards `/api/*` to the API. Production state-changing requests must also carry an `Origin`
matching `FRONTEND_ORIGIN`.

## Production deployment: Render API and PostgreSQL

1. Create a Render PostgreSQL database. Start with a clean database; do not copy
   the local Docker database unless a separate data migration is planned.
2. Create a Render Web Service from this repository with
   `student-planner-api` as its root directory.
3. Configure these backend environment variables:
   - `DATABASE_URL`: the PostgreSQL connection URL the app uses. On Neon, the pooled one.
   - `DIRECT_URL`: the connection URL migrations use. See "Database connections".
   - `JWT_SECRET`: a unique production secret of at least 32 characters.
   - `FRONTEND_ORIGIN`: the exact HTTPS Render Static Site origin, without a trailing slash.
   - `NODE_ENV`: `production`.
   - `AVATAR_STORAGE_PROVIDER`: `cloudinary`.
   - `CLOUDINARY_CLOUD_NAME`: the Cloudinary product-environment cloud name.
   - `CLOUDINARY_API_KEY`: the backend-only Cloudinary API key.
   - `CLOUDINARY_API_SECRET`: the backend-only Cloudinary API secret.
   Render supplies `PORT`; do not override it unless required.
4. Use `npm ci && npm run build && npm run prisma:migrate:deploy` as the build command. This applies
   committed migrations non-interactively and never resets the database. If a migration fails, the
   deploy stops and the previous version keeps running.
5. On a paid plan, run the migration as the pre-deploy command instead. The previous version still
   serves requests while migrations run, so migrations must stay compatible with it.
6. Use `npm start` as the start command, without migrations: a free service runs it on every
   wake-up, and the migration step made that about 18 seconds slower. Use `/api/health` as the health-check path.
7. Deploy, then confirm `https://<render-service>/api/health` returns
   `{ "status": "ok" }`.
8. Deploy `student-planner-react` as a Render Static Site with `VITE_API_URL` set to the static
   site's **own** HTTPS origin, not the API's, and a rewrite from `/api/*` to
   `https://<render-service>/api/*`. See "Session cookie" and the frontend README.
9. After the final frontend domain is known, set `FRONTEND_ORIGIN` to that exact
   origin and redeploy or restart the backend.
10. Verify registration, login, logout, session restoration, and per-user planner
    isolation using the production test plan.

Generate a production JWT secret locally and paste only its output into Render:

```bash
openssl rand -base64 48
```

Never put the generated value in a repository file or a `VITE_` variable.

Do not substitute `migrate dev`, `db push`, or `migrate reset` for `npm run prisma:migrate:deploy`.

## Database connections

The app connects with `DATABASE_URL` (`src/config/database.js`) and Prisma's migration commands connect
with `DIRECT_URL` (`prisma.config.js`):

```bash
DATABASE_URL="postgresql://USER:PASSWORD@ENDPOINT-pooler.REGION.aws.neon.tech/DATABASE?sslmode=require"
DIRECT_URL="postgresql://USER:PASSWORD@ENDPOINT.REGION.aws.neon.tech/DATABASE?sslmode=require"
```

`prisma migrate deploy` takes a PostgreSQL advisory lock. Through Neon's pooler that lock can stay
behind after the command ends, and the next deploy or restart then fails with a timeout. A direct
connection releases it when the command disconnects.

Set `DIRECT_URL` in the hosting environment **before** deploying this version. Without it
`prisma migrate deploy` stops with an error and the deploy fails. Never commit real values.

## Production test plan

1. Open production frontend.
2. Register User A.
3. Login.
4. Create Task.
5. Create Event.
6. Refresh.
7. Verify both persist.
8. Logout.
9. Login again.
10. Verify data returns.
11. Register User B.
12. Verify User A data is not visible.
13. Add User B data.
14. Switch back to User A.
15. Verify isolation.
16. Test task/event editing.
17. Test completion.
18. Test date reassignment.
19. Test Calendar markers.
20. Test Dashboard.
21. Test Today Summary.
22. Test mobile layout.
23. Check browser console.
24. Check backend logs.

## Password recovery

Configure `EMAIL_PROVIDER=resend`, `EMAIL_FROM` as an email address on a verified
sender domain, and `RESEND_API_KEY` in the hosting secret store. Production startup
requires configured delivery; development defaults to `EMAIL_PROVIDER=disabled`
and never logs reset links. Set `FRONTEND_ORIGIN` to the trusted frontend origin:
`http://localhost:5173` locally or the actual HTTPS frontend origin in production.
Reset links always use that origin, never a request Host header.

Apply `npm run prisma:migrate:deploy`, build/generate the API, deploy it, then
build/deploy the frontend. Existing accounts retain passwords and sessions.
Successful password resets invalidate all that user's earlier JWT cookies. Legacy
JWTs without a version remain valid at version zero until that user's first reset.
Authenticated requests now check the user's session version in PostgreSQL.

`POST /api/auth/forgot-password` accepts `{ "email": "..." }` and returns a generic
response, including unknown accounts or provider failures. `POST /api/auth/reset-password`
accepts `token`, `password`, and `confirmPassword`. See "Rate limits" for both.

Recovery tokens are random 32-byte secrets, SHA-256 hashed in PostgreSQL, valid
for 20 minutes, and replaced on each accepted request. Successful reset atomically
consumes the token and increments the session version. Provider requests time
out after 4 seconds; valid forgot requests have a 5-second response floor to mask
normal delivery timing. Failed deliveries revoke that request's token and log a
redacted operational warning. Monitor provider health; users can request a new
link after a failure. No durable email retry queue is included.

Password rules remain the existing 8–128 character policy, using bcrypt at 12
rounds. Existing bcrypt behavior beyond 72 bytes is unchanged. Do not log request
bodies or frontend reset query parameters in proxies, analytics, or error tracking.

Run `npm test` and `npm run verify:password-recovery` with a disposable PostgreSQL
database. The integration test intercepts Resend calls in memory; it sends no
external emails. `scripts/verify-password-recovery-migration.sh` verifies the
migration against a pre-existing account in its guarded disposable database.

## Rate limits

All windows are 15 minutes. A blocked request gets a 429 asking the user to try again later.

| Limit | Counts | Amount |
| --- | --- | --- |
| Login, per email and IP | Failed logins | 10 |
| Login, per email | Failed logins | 30 |
| Login, per IP | All attempts | 300 |
| Registration, per IP | All attempts | 100 |
| Reset link, per email | All requests | 3 |
| Reset link, per IP | All requests | 100 |
| New password, per IP | All attempts | 100 |
| Photo upload, per signed-in user | All uploads | 20 |

Emails are trimmed and lowercased first. A login is counted when it starts and removed unless it
ends as a wrong email or password, so parallel attempts cannot pass the limit and successful logins
and server errors are not counted. Limits use the submitted email before any lookup, so limits and
replies are the same whether or not the account exists. The new-password limit can be loose because
reset tokens are 32 random bytes, expire after 20 minutes and work once.

### Known limits of this design

- **Website visitors do not have a reliable IP address.** Requests forwarded by the Render static
  site reach the API with a changing Cloudflare address, shared by many visitors. The per-email
  login limit does most of the work there; the email and IP limit is weak.
- **Someone can block another person's login** for up to 15 minutes by failing 30 times with their
  email, or their reset links by requesting 3. Existing sessions keep working.
- **Trying one password on many emails** is only slowed by the per-IP limits.
- **Counts are in memory.** They reset when the API restarts or sleeps, and are not shared between
  instances. Use a shared store before running more than one.

## Client IP addresses behind Render

`src/config/trustProxy.js` resolves the client address. A request sent directly to the Render
service arrives as `<client-supplied>, client, Cloudflare, 10.x`, so only the socket, Render's
internal proxies, and the Cloudflare hop in front of them are trusted.

No header identifies the client on both paths (measured December 2026). Through a static site
rewrite, `CF-Connecting-IP` and `True-Client-IP` hold a proxy address, and the client's position in
`X-Forwarded-For` differs from a direct call. The API cannot tell the paths apart, because a direct
caller can send a matching `X-Forwarded-For` or `X-Forwarded-Host`. Do not use
`trust proxy: true`, trust every Cloudflare address, or read one of these headers instead: clients
could then forge their address.

## Notifications

- Devices that turned on notifications get a summary from 07:00 (today, overdue work, and exams in 3 or
  7 days) and from 18:00 (tomorrow), in the person's own time zone, plus their own reminders. Nothing is
  sent when there is nothing to say, and each summary is sent once.
- The API sends what is due when it starts and then every minute (`src/modules/notifications`).
- **A free Render server sleeps after 15 minutes without requests and cannot send while asleep.**
  `.github/workflows/notifications.yml` wakes it every hour, so a message can arrive an hour or more
  late, and this uses part of the workspace's 750 free hours a month. On an always-on server the
  workflow is not needed.
- GitHub pauses scheduled workflows after 60 days without repository activity.
- No extra secret is needed: the push key pair comes from `JWT_SECRET`. After changing that secret, a
  device receives notifications again once the person has opened the app on it.
- Only known push services are contacted (`src/services/push.js`).

## Account emails

A welcome email follows registration, and a sign-in email follows a sign-in from a browser the person has
not used before. They use the same Resend settings as password recovery. Resend delivers to other people
only from a **verified domain**; `onboarding@resend.dev` reaches only the Resend account's own address.
A failed email never blocks registration or sign-in; it is logged as "email delivery failed".
