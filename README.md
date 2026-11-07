# CORTEX website and community platform

Next.js App Router, React, Hono API, Prisma, and PostgreSQL (Supabase in production). The repository contains the website, member platform, admin console, database schema, and deployment configuration.

## Architecture

```
src/
  app/                 Next.js pages (server components) and route handlers
    api/[[...route]]/  mounts the Hono API at /api (the only API entry point)
    admin/             admin console pages; each page checks permissions server-side
    media/[name]/      serves uploaded images
  server/              server-only code
    app.ts             Hono app: middleware (origin guard, viewer), route mounting, cron endpoint
    core.ts            request helpers: body() with size cap + Zod, need() permission check, errors
    routes/            HTTP handlers, one file per area (auth, me, posts, teams, events, admin, ...)
    posts.ts, profiles.ts, roadmaps.ts, problems.ts, resources.ts, teams.ts
                       read queries shared by API routes and server components
    site.ts            site settings, divisions, leadership, announcements
    media.ts           upload folder, image types, file-signature check
  lib/                 shared modules
    auth.ts            sessions, viewer resolution, requirePerm()
    permissions.ts     every permission and the default role -> permission map
    db.ts, rate-limit.ts, audit.ts, crypto.ts, email/ (outbox + templates)
    constants.ts, utils.ts, api-client.ts   (safe to import from client components)
  components/
    site/              header/navbar, footer, intro and page effects
    ui/                generic building blocks (forms, Markdown, buttons, pagination)
    brand/, events/, profile/, admin/, cards.tsx, *-editor.tsx   feature components
prisma/                schema.prisma, migrations/, seed scripts
tests/                 unit.test.ts (no server) and api.test.ts (against a running local server)
```

**Request flow.** Pages render on the server and read data by calling `src/server/*` query functions directly; they never call the HTTP API. Client components change data through `api()` in `src/lib/api-client.ts`, which calls `/api/...`. Every API handler validates input with `body(c, zodSchema)` and authorizes with `need(c, "permission.key")`; hidden UI is never treated as authorization.

**Conventions.**
- Pages and components import queries from `@/server/<area>`, never from `@/server/routes/*`. Route files contain HTTP handling only.
- New permissions go in `PERMISSIONS` in `src/lib/permissions.ts`, then `npm run db:seed:roles`.
- Modules that use `node:*` or the database stay under `src/server` or in server-only `src/lib` files (`db`, `auth`, `crypto`, `email`, `rate-limit`, `audit`), never in client components.
- Schema changes always ship as a Prisma migration (see Local setup).

## Admin access

- Production website: `https://cortex-club-website.vercel.app`
- GitHub repository: `Cortex-Club/Cortex`; production deploys from `main`.
- Vercel production project: `cortex_club`. The production URL above is its live domain alias.
- Supabase production project: `Cortex_Website_project's` (project reference `vyqivfgexmqztveggrje`). The project reference is an identifier, not a database password or API key.
- Admin console: sign in at `https://cortex-club-website.vercel.app/login?next=/admin`, then open `/admin`. The console checks the signed-in account's server-side permissions.
- Production credentials are held in Vercel Project Settings → Environment Variables. The bootstrap command reads `ADMIN_EMAIL` and `ADMIN_PASSWORD` (or the `SEED_ADMIN_*` fallback). Never put actual credentials in this file, source code, Git, screenshots, or support messages.
- Rotate credentials by updating both production variables, then run `npm run admin:sync:production` from a trusted machine with a private `.env.production` containing the matching production `DATABASE_URL` and admin variables. A changed password revokes that account's existing sessions. Do not run this during ordinary builds or deployments.
- `npm run build` deliberately does not synchronize, create, or reset admin accounts.
- Your data (India's DPDP Act): every account can download its data as JSON and delete itself at `/dashboard/settings`. Deletion erases personal data, ends all sessions and frees the email; published articles, comments and challenges stay, credited to "Deleted member". It is refused for the last administrative officer and for team leads until they hand over. Deleted accounts show a `deleted` chip in `/admin/users` and cannot be restored.
- Two-factor login (authenticator app codes): any account can turn it on at `/dashboard/settings`; admins see a reminder in `/admin` until they do. It applies to password and Google/GitHub sign-in alike. Each user gets 10 one-time recovery codes. If someone loses both phone and codes, an administrator with `role.assign` can use **Reset two-factor login** at `/admin/users` after confirming who is asking (audited, emailed to the user, and their sessions end).

### Roles and permissions

The backend checks permissions on every protected API route. Hiding a dashboard link is not authorization.

| Role | Access |
| --- | --- |
| Administrator, President, Vice President, Faculty Coordinator | Full platform administration when the matching account role is assigned. These are platform roles, not just display titles. |
| Division Lead / Community Team Lead | Member capabilities plus roadmaps for the assigned division. |
| Treasurer | Event registration lists and waitlist management. |
| Community Member / Associate | Member features such as profile, teams, writing, challenges, and contact details members choose to share. |
| Learner | Basic signed-in profile, directory, discussions, saves, and learning progress. |

An administrator with `role.assign` can grant/revoke roles at `/admin/users`. `site.manage` controls homepage content, divisions, leadership entries, and media at `/admin/website`, `/admin/leadership`, and `/admin/media`. Membership applications are reviewed at `/admin/applications`; events and signups at `/admin/events`; users at `/admin/users`; moderation at `/admin/moderation`; team/project records at `/admin/teams`; Problem Lab at `/admin/problems`; taxonomy at `/admin/taxonomy`; research resources at `/admin/research`; settings at `/admin/settings`; and audit records at `/admin/audit`. Available navigation depends on the signed-in account's permissions.

### Routine content updates

- Homepage, About, Join copy, contact location, and the membership-window toggle: `/admin/website`.
- Leadership and team-page titles, vacant positions, and links to existing profiles: `/admin/leadership`. A display title such as **Junior President** or **Junior Vice President** does not create a user, profile, or platform permission. Assign any account access separately at `/admin/users`.
- Research Radar: `/admin/research`; roadmaps: `/learn/manage`; Problem Lab review and approval: `/admin/problems`.
- Insights can be drafted by eligible Community members at `/insights/write`; administrators with moderation access review public posts through `/admin/moderation`.
- CORTEX membership is a separate, selective pathway for interested students from every branch. Applications should remain closed except when a session ends and current third-year members move into fourth year, or when a Community position is vacant. The administrator opens the window in `/admin/website`; selection includes auditions. Do not publish a speculative opening date.

Public leadership entries can link to an existing public profile using its profile slug. Profile images, social URLs, and interests are taken from the member's own profile when available. Do not create placeholder people or publish a private login email as profile contact information.

## Local setup

Requirements: Node.js 24, npm, and Docker. Local development uses PostgreSQL 16 from `docker-compose.yml`, the same engine as CI and production.

```powershell
npm ci
Copy-Item .env.example .env
# Set local-only SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD in .env before a fresh seed.
npm run db:up      # starts the local PostgreSQL container
npm run setup      # generates the client, applies migrations, seeds content and a local admin
npm run dev
```

Open `http://localhost:3000`. `npm run setup` is for a new local database. Do not use `setup` or `db:reset` against production.

Useful local commands:

```powershell
npm run typecheck
npm test           # start `npm run dev` first to include the API integration tests
npm run build
npm run db:reset   # drops and recreates the local database, then seeds it
npm run db:seed:roles
```

Schema changes: edit `prisma/schema.prisma`, then run `npx prisma migrate dev --name <change>` and commit the new folder under `prisma/migrations/`. Production applies it with `npm run db:migrate:deploy` (see below).

The API integration tests run only when a server responds at `TEST_BASE_URL` (default `http://localhost:3000`). If no test server is running, those tests are reported as skipped. For a local isolated test database, run `npm run test:prepare` after seeding; it opens applications in that test database so membership-flow tests can run. The suite also verifies that closing applications returns 409 and stores no application. The GitHub Actions workflow starts an API server against its own temporary PostgreSQL service, runs the integration suite, and builds the app; it never uses production data. Do not run API tests or `test:prepare` against production data. Configure branch protection to require the `Verify / check` status before merging if you want GitHub to block unverified changes.

PostgreSQL is used everywhere, so local, CI and production run the same migrations. Do not commit `.env`, `.env.local`, `.env.production`, database files, or secret values.

## Production environment

Set variables in Vercel → Project → Settings → Environment Variables for the intended Production/Preview environments, then redeploy. Use the Supabase transaction pooler URL for application runtime (port `6543`); use a direct or session-pooler URL only for controlled migration work. Required/optional variables:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection to the Supabase project. Required. Keep it private. |
| `APP_URL` | Canonical public URL used in email links and metadata. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Deliberate one-time admin bootstrap/rotation input; keep encrypted and rotate after initial setup. |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | Fresh local seed credentials; do not use as routine production credentials. |
| `CRON_SECRET` | Shared secret for scheduled endpoints, if configured. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` | Account verification, password reset, and platform email. |
| `GOOGLE_ANALYTICS_ID` | Optional analytics ID; analytics loads only after consent. |
| `GOOGLE_SITE_VERIFICATION` | Optional Google Search Console verification token. |
| `NEXT_PUBLIC_INTRO` | Optional intro behavior (`session`, `always`, or `off`). |

Do not paste secret values into GitHub issues, the README, or a public browser console.

## Database migrations and rollout

The schema change in `prisma/migrations/20261104000000_durable_uploads_rate_limits/migration.sql` adds a nullable media byte column and a rate-limit table. It does not delete existing rows. New images become durable in PostgreSQL; the app keeps a local-file fallback for older records during rollout. On Vercel, new uploads return 503 until this migration is applied (a disk fallback there is not durable). Persistent rate limits are shared by serverless instances; an in-memory fallback remains if the additive table has not yet been applied.

Before production migration:

1. Take/verify a Supabase backup and confirm the correct project/environment.
2. Inspect migration state with `npm run db:migrate:status` using the intended production `DATABASE_URL`.
3. If Prisma reports the existing initial schema migration as pending even though the tables already exist, stop and baseline migration history with the database owner; do not run `migrate deploy` blindly.
4. When migration history is correctly baselined, apply the additive migration with `npm run db:migrate:deploy`, then verify the new columns/table and test profile image reads/uploads and API rate limiting.

### Production migrations workflow

`.github/workflows/migrate.yml` runs `prisma migrate deploy` against production. It is manual only: after merging a PR that adds a migration, take a backup, then go to **Actions → Migrate production database → Run workflow**, keep the branch on `main`, type `migrate production`, and click **Run workflow**. Any other branch or phrase skips the job.

One-time setup (needs repository admin): **Settings → Environments → `production` → Add environment secret**, named `PRODUCTION_DATABASE_URL`, with the Supabase **session pooler** URL (Supabase → Connect → Session pooler, port `5432`). Do not use the `6543` transaction pooler the app uses, nor "Direct connection" (IPv6 only, which GitHub runners lack). Leave the Supabase GitHub integration's "Deploy to production" off; it reads `supabase/migrations`, which this project does not use.

The workflow stops before changing anything if the secret is missing, points at port `6543`, cannot connect, or the first migration is not recorded as applied (an un-baselined database, step 3 above).

Keep the secret on the environment, not at repository level: a repository secret can be read by any workflow pushed on any branch. On the `production` environment, set **Deployment branches and tags → Selected branches → `main`** so only `main` can use it. (Required reviewers are not available for private repositories on this GitHub plan; the typed confirmation phrase is the approval step.)

Do not run destructive resets against Supabase. The old `storage/uploads` folder is not durable on Vercel; files that existed only in an old function's local filesystem cannot be recovered by this code. Re-upload an image if the old URL no longer works.

## Backups

`.github/workflows/backup.yml` runs on the 1st of every month (and on demand: **Actions → Back up production database → Run workflow**). It dumps the app's `public` schema with `pg_dump` 17, encrypts it with AES-256 using `BACKUP_PASSPHRASE`, and keeps it as a workflow artifact for 90 days. The dump is never stored unencrypted.

One-time setup: **Settings → Environments → `production` → Add environment secret** named `BACKUP_PASSPHRASE`, 20+ random characters. Keep a copy somewhere safe outside GitHub (a password manager): without it the backups cannot be opened.

Restore (into a scratch database first, never straight over production):

```bash
gpg --decrypt cortex.dump.gpg > cortex.dump          # asks for BACKUP_PASSPHRASE
pg_restore --no-owner --no-privileges --clean --if-exists -d "$SCRATCH_DATABASE_URL" cortex.dump
```

## Data retention

The daily cron (`/api/cron/email`) also deletes data that is no longer needed:

| Data | Kept for |
| --- | --- |
| Expired sessions, used or expired email links | removed as soon as they are dead |
| Event registrations (names, emails, answers) | 1 year after the event ended |
| Sent or failed outgoing emails | 90 days |
| Audit log | 2 years |

Other security features: a sign-in from a browser the account has no live session on emails the owner ("New sign-in"); the CSP reports violations to `/api/csp-report`, logged as `[csp] …` in the Vercel logs; and the CI `secrets` job scans every commit with gitleaks (reviewed false positives in `.gitleaksignore`).

## Deployment

The Vercel project is linked to this repository and deploys the `main` branch. A production deployment builds the app and Prisma client but does not mutate admin accounts or production data. Before promoting schema-dependent code, apply the additive migration using the steps above. Verify the production deployment, sign-in, `/admin`, member profile image delivery, and the public team gallery after deployment.

## Feature notes

- The home team gallery uses visible leadership entries and linked public member profiles. The President is featured first; keyboard arrows, gallery arrows, trackpad horizontal scrolling, touch swipes, and a details dialog are supported.
- Team members' public interests and profile links come from public profile fields. Private account email, authentication tokens, and password hashes are never part of the public profile payload.
- New member interest options are maintained in `PROFILE_INTERESTS` in `src/lib/constants.ts`.
- Admin changes to titles/content should be made in the admin console so the change is auditable and editable later.
