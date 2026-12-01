# Technical details

[Back to README](README.md)

## Mobile installation

`public/manifest.webmanifest` requests standalone display and uses `/` as the
app's start URL and scope. Shared metadata in `views/partials/app-head.ejs`
enables home-screen launching on Android and iOS. App icons live in
`public/icons`; the 192px and 512px icons include padding for maskable shapes.

Deploy over HTTPS and serve the manifest and icons publicly. Installation is
handled through the browser's **Add to Home screen** or **Install app** action;
automatic install prompts depend on the browser. Browser tabs keep their
normal address bar; standalone display applies when launched from the installed
icon. External video links still open separately.

There is no offline cache or service worker: song pages and admin forms always
use the server, so installation does not make songs available offline.

## Tests

Run `pnpm test` to build TypeScript and run all tests.

## Admin mode

Set `ADMIN_PASSWORD` to a strong, unique password in `.env`, then restart the
server. Use **Admin login** on the home page to sign in. Only signed-in admins
can add, edit, or delete songs; everyone can view songs and transpose chords.
If the password is empty or missing, admin login is disabled.

Logins expire after eight hours, enforced by the server. Sessions use signed,
HTTP-only cookies shared across server instances, so Vercel cold starts do not
break login or form tokens. Cookies contain no passwords and are signed, not
encrypted. Logging out removes the browser's session cookie; a previously copied
cookie remains valid until expiry. Changing `ADMIN_PASSWORD` or `SESSION_SECRET`
invalidates existing cookies on all instances running the new configuration.
Use a strong `ADMIN_PASSWORD`; optionally set `SESSION_SECRET` to a separate
random secret (at least 32 bytes) with the same value across instances.
Login attempts are rate limited, and all modifying forms require session-bound
form tokens.

Use HTTPS when deployed; `NODE_ENV=production` requires HTTPS for session cookies.
Vercel's HTTPS proxy is trusted automatically when `VERCEL=1`.
For other deployments where HTTPS is terminated at a reverse proxy, configure Express's `trust proxy`
for that trusted proxy before the session middleware. Do not expose Supabase
write credentials to browsers; protect direct database access with Supabase RLS.

On Vercel, configure `ADMIN_PASSWORD`, `SUPABASE_URL`, and `SUPABASE_KEY` in
**Settings > Environment Variables**, then redeploy. Set `SESSION_SECRET` there
too if using it. Login rate limits are per instance; use platform-level rate
limiting for a limit shared across all instances.

## Run with local data

```sh
pnpm dev:local
```

Open http://localhost:3000. Songs are read from `src/data/songs.json`.
Adding, editing, and deleting songs saves changes to that file, including across
restarts. No Supabase credentials or connection are needed. Local changes do not
sync to Supabase.

## Run with Supabase

Set `SUPABASE_URL` and `SUPABASE_KEY` in `.env`, then run `pnpm dev`.
Supabase remains the default storage. You can also set `DATA_SOURCE=local` in
`.env` to make the default command use the local file.

For a compiled server, run `pnpm build`, then
`DATA_SOURCE=local node dist/server.js` (or omit `DATA_SOURCE` for Supabase).
The compiled server uses the same `src/data/songs.json`; keep it alongside the
project's `views` and `public` directories.
