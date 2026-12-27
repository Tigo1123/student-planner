# Student Planner React

The authenticated Student Planner frontend. Calendar, tasks, school events,
dashboard summaries, and date reassignment are rendered with React. Planner
records are loaded from the Student Planner API and scoped to the signed-in user.

## Local setup

1. Install dependencies with `npm install`.
2. Set `VITE_API_URL` to the Student Planner API origin (for example,
   `http://localhost:4000`).
3. Start the app with `npm run dev`.

The API must allow this frontend origin and accept credentialed requests. JWTs
remain in the API's HttpOnly session cookie and are never read by this app.

## Render Static Site deployment

- Root directory: `student-planner-react`
- Build command: `npm run build`
- Output directory: `dist`
- Environment variable: `VITE_API_URL=https://<static-site-domain>`, this site's own address

Add these Render rewrite rules, in this order:

1. `/api/*` to `https://<render-service-domain>/api/*`
2. `/*` to `/index.html`

The first makes API requests same-site, which the `SameSite=Lax` session cookie needs. Do not point
`VITE_API_URL` at the API service: the browser would then not send the cookie, and sign-in would
not last. The second lets direct visits to
`/login`, `/register`, `/forgot-password`, `/reset-password`, `/onboarding`, and `/app` work with React Router. Set
`VITE_API_URL` for Production (and any Preview environment you intend to test),
then redeploy after changing it because Vite embeds the value at build time.

The Render API's `FRONTEND_ORIGIN` must exactly match the final frontend HTTPS
origin and must not include a trailing slash.

The app includes a web app manifest, an install prompt on supported browsers,
and a service worker that caches the app shell and same-origin static assets.
Installability requires an HTTPS deployment (or localhost during development).
The service worker does not cache API responses, so signed-in planner data and
changes still require a connection to the API.

Password recovery uses the API's configured `FRONTEND_ORIGIN` to build reset links.
Keep the existing Render `/*` → `/index.html` rewrite (not a redirect); query
parameters must be preserved. The HTML sets `Referrer-Policy` via a no-referrer
meta tag to protect reset links. Do not collect reset URL query strings in analytics.

## Offline mode

- The production build adds the list of built files to `service-worker.js` (see `vite.config.js`), so the
  app opens without a connection. It does not run in `npm run dev`; use `npm run build` and `npm run preview`.
- `src/api/offlineStore.js` saves API replies in the browser and shows them when the API cannot be
  reached. Offline, the planner is read-only.
- The saved data belongs to one user. It is deleted at sign-out, when the session ends, and before
  another sign-in. Until then it stays on the device, so people should sign out on shared computers.
