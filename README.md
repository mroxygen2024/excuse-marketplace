# Excuse Marketplace

**Bad excuses. Great creativity.** A community board where students and developers anonymously share funny excuses and vote for the best. Entertainment only.

Visitors can browse, search and filter ticket-style excuse cards by category or time, and copy them. Signed-in users can post, vote, report and save excuses. Admins get moderation tools and an "Under the Hood" panel that shows the real path of a cached request. All illustrations are original SVG in `web/src/art.tsx`; motion uses GSAP and CSS and respects `prefers-reduced-motion`.

## Architecture

One package, one deployable process. In production Express serves both the API and the built frontend from the same origin.

```
Browser (React) ──/api──> Express ──> PostgreSQL (Prisma)
                             └──────> Redis (leaderboard cache)
```

| Path | Contents |
| --- | --- |
| `web/` | React, Vite and Tailwind frontend |
| `server/` | Express API: `routes/`, `middleware.ts`, `lib/` |
| `shared.ts` | Zod rules used by both frontend and backend |
| `prisma/` | Schema, migrations, seed (safe to re-run) |
| `tests/` | Vitest and Supertest suites |

**Stack:** React, TypeScript, Vite, Tailwind CSS, GSAP, Lucide, Express 5, Prisma 6, PostgreSQL, Redis, `openid-client`, `jose`, Zod, Vitest.

## Setup

Needs Node 22+, pnpm, PostgreSQL and Redis.

```bash
pnpm install
cp server/.env.example server/.env   # backend settings, then fill it in
cp web/.env.example web/.env         # frontend settings
pnpm db:local             # optional: private PostgreSQL in ./.data on port 5433
pnpm db:generate
pnpm db:migrate
pnpm db:seed
pnpm dev                  # http://localhost:5173
```

`pnpm db:local` uses installed PostgreSQL binaries and needs no root. It writes a random password to `.data/pgpassword`; put it in both database URLs. Stop it with `bash scripts/local-db.sh stop`. To use another server, create two databases, the test one with a name ending in `_test`.

### Environment variables

The frontend has its own file, `web/.env`, with `BACKEND_URL` (where `/api` is forwarded) and `PROXY_SECRET`. Neither reaches the browser. The backend uses `server/.env`:

| Variable | Purpose |
| --- | --- |
| `NODE_ENV` | `production` enables Secure, prefixed cookies and HSTS |
| `PORT` | API port |
| `APP_ORIGIN` | Allowed browser origins, comma-separated. Sign-in returns to the first |
| `DATABASE_URL`, `TEST_DATABASE_URL` | PostgreSQL. Tests erase the test database |
| `REDIS_URL` | Redis |
| `ACCESS_TOKEN_SECRET`, `CSRF_SECRET` | Different values from `openssl rand -hex 32` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google OAuth |
| `GOOGLE_REDIRECT_URI` | Optional; defaults to the first `APP_ORIGIN` plus `/api/auth/google/callback` |
| `ADMIN_EMAILS` | Verified emails that become ADMIN at sign-in |
| `ACCESS_TOKEN_TTL_SECONDS`, `REFRESH_TOKEN_TTL_DAYS` | Default 900 and 7 |
| `PROXY_SECRET` | Shared with Vercel so rate limits count real visitors. Empty locally |
| `TRUST_PROXY` | Number of reverse proxies in front of the app |

### Google OAuth

1. In Google Cloud Console, configure the OAuth consent screen and add yourself as a test user.
2. Create an **OAuth client ID** of type **Web application**.
3. Add the redirect URI `http://localhost:5173/api/auth/google/callback`, plus the production equivalent.
4. Put the client ID and secret in `server/.env` and restart `pnpm dev`.

Until then browsing works and sign-in reports that it is not configured. There is no demo login.

### Making an admin

Add the address to `ADMIN_EMAILS` and sign in again. Removing it does not demote an existing admin; do that in the database, where it takes effect immediately:

```sql
UPDATE "User" SET role = 'USER' WHERE email = 'person@example.com';
```

## Commands

`pnpm test` · `pnpm typecheck` · `pnpm lint` · `pnpm build` · `pnpm audit --audit-level=high`

## Deployment: Vercel and Render

The browser only talks to Vercel. `middleware.ts` forwards `/api` to Render, so login cookies stay first-party and work in every browser. Do not point the browser at the Render URL directly.

1. **Render:** New > Blueprint, pick this repository. `render.yaml` creates the API, PostgreSQL and Redis. Enter `APP_ORIGIN` (your Vercel URL), `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `ADMIN_EMAILS`. Migrations run at start.
2. **Vercel:** import the repository and keep the root directory. Add `BACKEND_URL` (the Render URL) and `PROXY_SECRET` (copy it from Render's environment page). Deploy.
3. **Google:** add `https://YOUR-APP.vercel.app/api/auth/google/callback` as an authorised redirect URI.
4. If the Vercel URL changed, update `APP_ORIGIN` on Render.
5. Optional sample data, using the database's external URL: `DATABASE_URL='...' pnpm db:seed`. It adds fictional excuses and votes.

Sign-in works on the production Vercel URL only; preview deployments have other addresses and are refused by the origin check.

Both hosts can deploy on each push by themselves. The CI `deploy` job is for a deploy hook and is skipped unless `DEPLOY_ENABLED` is `true`.

## Security

- **Sign-in:** Authorization Code flow with PKCE, state and nonce. Issuer, audience, expiry and ID token signature are checked.
- **Sessions:** 15-minute access token and 7-day refresh token in HttpOnly, SameSite=Lax cookies. Only SHA-256 hashes of refresh tokens are stored.
- **Rotation:** every refresh replaces the token in one transaction, under a per-session lock. Reusing an old token revokes the whole session, including its access token. The browser serialises refreshes across tabs.
- **CSRF:** an HMAC token bound to the session, sent in a header, plus an Origin check on every state-changing request.
- **CORS:** explicit allow-list; other origins get 403.
- **XSS:** content is rendered as text only, with a CSP that allows scripts only from this origin.
- **Authorization:** checked on the server, with the role read from the database on each request.
- **Limits:** rate limits on auth, submissions, votes and reports; 10 KB request bodies.

## Cache demonstration

```bash
curl -si http://localhost:5173/api/leaderboard | grep -i x-cache   # MISS
curl -si http://localhost:5173/api/leaderboard | grep -i x-cache   # HIT
```

Entries last 60 seconds. Voting, posting or removing an excuse invalidates them. With Redis down the endpoint answers from PostgreSQL with `X-Cache: BYPASS`. The admin dashboard has a panel showing the same thing.

## Known limitations

- Rate-limit counters live in process memory, so running several instances needs a shared store.
- If Redis fails during a vote and then recovers, the leaderboard can be up to 60 seconds stale.
- Losing the response to a refresh request can sign the user out, because the retry looks like token reuse.
- Refresh expiry slides with use; there is no absolute session limit. Expired session rows are not purged.
