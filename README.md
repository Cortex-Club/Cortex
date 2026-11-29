<div align="center">

# CORTEX

### Beyond the obvious.

**The AI-focused student society at Dronacharya College of Engineering, Gurugram.**

[Website](https://www.cortexdce.club) · [Team](https://www.cortexdce.club/team) · [Events](https://www.cortexdce.club/events) · [Join](https://www.cortexdce.club/join) · [Instagram](https://www.instagram.com/thecortex.dce)

[![License: MIT](https://img.shields.io/badge/License-MIT-c8102e.svg)](LICENSE)

</div>

---

## About CORTEX

CORTEX is a college-wide community for students interested in artificial intelligence, software, data, systems and the technology shaping tomorrow. Students from every branch and year are welcome to learn with us. No prior technical experience is needed. We read papers, then build things.

<table>
<tr>
<td width="33%" valign="top">

**Mission**

Promote peer learning, practical AI engineering, career guidance, industry connections and accountable, faculty-guided project work.

</td>
<td width="33%" valign="top">

**Vision**

A college-wide community where students from every branch and year learn together, build useful projects and grow into thoughtful technologists.

</td>
<td width="33%" valign="top">

**Philosophy**

Learn by doing, share knowledge, include students at all skill levels, and work under faculty guidance.

</td>
</tr>
</table>

### Why CORTEX

AI is moving faster than any syllabus. CORTEX gives students a place to keep up together: to learn the fundamentals properly, read what the field is publishing, and turn ideas into working projects alongside peers, with faculty guidance and accountability. **Think. Explore. Build.**

### What we do

| | |
| --- | --- |
| **Insights** | Technical articles and discussions written by members |
| **Research Radar** | Curated research reading, with a short note on why each piece matters |
| **Learning Hub** | Structured learning roadmaps, from Git to coding agents |
| **Problem Lab** | Problem-solving challenges that members take on as project teams |
| **Events** | Talks, workshops, hackathons and society sessions |

### Our divisions

Members collaborate across divisions; project teams are never limited to one.

| Division | What it does |
| --- | --- |
| **Technical** | Designs learning tracks and technical sessions, mentors project groups, reviews code and maintains shared notes and resources. |
| **Events** | Organises hackathons, workshops and competitions; coordinates speakers, venues, schedules, registrations and permissions. |
| **Outreach & Marketing** | Manages social media and community communications, creates promotional materials, onboards members and promotes club activities. |

### Membership

Anyone at the college can create an account to learn: follow roadmaps, read, save and join discussions. **Community membership** is a separate, selective pathway with auditions. Members write and publish articles, propose Problem Lab challenges, form project teams and collaborate with other members.

1. Create an account and verify your email.
2. Complete your profile.
3. Apply when a selection round opens: after each session, as third-year members move into fourth year, or when a Community seat falls vacant.
4. Take part in the audition round.
5. CORTEX contacts you with the outcome.

Interest and commitment matter more than experience. See [cortexdce.club/join](https://www.cortexdce.club/join).

### Leadership

CORTEX is run by its student leadership with a faculty coordinator, and a new team takes over each session. Meet this year's team, and every past one, at [cortexdce.club/team](https://www.cortexdce.club/team).

---

## About this repository

This is the source of [cortexdce.club](https://www.cortexdce.club): one Next.js app that serves the public site, a signed-in member platform and an admin console, backed by PostgreSQL.

### Contents

- [What it does](#what-it-does)
- [Tech stack](#tech-stack)
- [Run it locally](#run-it-locally)
- [Commands](#commands)
- [How the code is organised](#how-the-code-is-organised)
- [Testing](#testing)
- [Accounts, roles and security](#accounts-roles-and-security)
- [Running the site (admin guide)](#running-the-site-admin-guide)
- [Releasing changes](#releasing-changes)
- [Environment variables](#environment-variables)
- [Backups and restore](#backups-and-restore)
- [Data retention](#data-retention)
- [Troubleshooting](#troubleshooting)
- [License](#license)

---

## What it does

**Public site**
- Homepage with the current team as 3D flip cards, divisions, events and the latest writing.
- `/team`: every year's team. Past years stay listed; next year's team can be added early and shows as *Upcoming*.
- `/events`, `/insights` (articles), `/research` (Research Radar), `/learn` (roadmaps), `/problems` (Problem Lab), `/teams` (project teams), `/members` (community directory), `/join`.
- Every member has a public profile at `/members/<username>`, with their position tag (for example *Vice President*) when they hold one.

**Members**
- Sign up with email and password, Google or GitHub. Google and GitHub sign-up import the profile photo, and GitHub also fills in the GitHub link.
- A welcome step after the first sign-in asks for a unique username, branch, year, skills, interests and any questions the admins add.
- A dashboard with learning progress, saved items, events and questions. Approved members also get writing, project teams, challenges and the membership workspace.
- Two-factor login, a data download, and self-service account deletion.

**Admins** (`/admin`, shown according to each account's permissions)
- Website copy, the team (by year), events, applications, users and roles, moderation, research, Problem Lab, taxonomy, media, emails, settings and the audit log.

## Tech stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16 (App Router), React 19, TypeScript |
| API | Hono, mounted at `/api` |
| Database | PostgreSQL through Prisma 7: Postgres 16 in Docker locally, Supabase (Postgres 17) in production |
| Styling and motion | Tailwind CSS 4 and hand-written CSS; Motion and GSAP |
| Validation | Zod |
| Tests | Vitest (unit and API), Playwright (browser, desktop, tablet and phone) |
| Hosting | Vercel (region `dub1`), with a daily cron for email and clean-up |

Sign-in is built into the app (sessions, bcrypt, Google and GitHub OAuth with PKCE, TOTP two-factor). Supabase is used only as the database host.

> **Next.js 16 differs from older versions.** Before writing framework code, read the matching guide in `node_modules/next/dist/docs/` (see `AGENTS.md`).

## Run it locally

You need **Node.js 24**, **npm** and **Docker Desktop**.

```powershell
npm ci
Copy-Item .env.example .env
# In .env, set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD (local-only values) before the first seed.
npm run db:up      # start PostgreSQL in Docker
npm run setup      # generate the Prisma client, apply migrations, seed content and a local admin
npm run dev
```

Open http://localhost:3000 and sign in with the seed admin. The admin console is at `/admin`.

Locally, email is not sent. Messages go to the email outbox in the database (`/admin/emails`). Google and GitHub buttons appear only once their client IDs are set; see [docs/oauth-setup.md](docs/oauth-setup.md).

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server on port 3000 |
| `npm run build` / `npm start` | Production build, and serving it |
| `npm run typecheck` | TypeScript check |
| `npm test` | Unit tests, plus the API tests when a server answers on `TEST_BASE_URL` (default `http://localhost:3000`) |
| `npm run test:e2e` | Playwright browser tests (builds and starts its own server on port 3200) |
| `npm run db:up` | Start the local database |
| `npm run db:reset` | Wipe the **local** database, migrate and seed again |
| `npx prisma migrate dev --name <change>` | Create a migration after editing `prisma/schema.prisma` |
| `npm run db:seed:roles` | Sync roles and permissions after editing `src/lib/permissions.ts` |

Never point `setup`, `db:reset`, the tests or a local server at the production database.

## How the code is organised

```
src/
  app/                  pages (server components) and route handlers
    api/[[...route]]/   mounts the Hono API at /api: the only API entry point
    admin/              admin console; every page checks permissions on the server
    team/               /team: each year's team
    welcome/            first-sign-in profile step
    media/[name]/       serves uploaded images from the database
  server/               server-only code
    app.ts              Hono app: middleware, route mounting, cron endpoint
    core.ts             body() (size cap + Zod), need() (permission check), errors
    routes/             HTTP handlers, one file per area (auth, me, admin, posts, events, ...)
    profiles.ts         profiles, the directory, each year's team (getTeam)
    profile-update.ts   username rules and profile edits (shared by members and admins)
    site.ts             site settings, divisions, team years
    media.ts            image storage and avatar import
    account.ts, membership.ts, two-factor.ts, admin-stats.ts, posts.ts, problems.ts, ...
  lib/                  shared modules
    auth.ts             sessions and the signed-in viewer
    oauth.ts            Google and GitHub sign-in
    permissions.ts      every permission and the default role map
    crypto.ts           encryption of private fields
    db.ts, rate-limit.ts, audit.ts, totp.ts, email/
    constants.ts, utils.ts, api-client.ts   (safe in client components)
  components/           site chrome, UI building blocks, home, dashboard, profile, brand
prisma/                 schema.prisma, migrations/, seed scripts
tests/                  unit.test.ts and api.test.ts
e2e/                    Playwright specs
docs/                   setup guides
.github/workflows/      CI, production migrations, Dependabot (backups: private cortex-backups repo)
```

**Request flow.** Pages render on the server and call `src/server/*` functions directly; they never call the HTTP API. Client components change data through `api()` in `src/lib/api-client.ts`, which calls `/api/...`. Every API handler validates input with `body(c, schema)` and checks access with `need(c, "permission.key")`. Hiding a button is never treated as access control.

**Conventions**
- Pages import from `@/server/<area>`, never from `@/server/routes/*`; route files hold HTTP handling only.
- Code that touches the database or `node:*` stays in `src/server` or the server-only files in `src/lib`.
- Every schema change ships as a Prisma migration in `prisma/migrations/`.
- New permissions go in `PERMISSIONS` in `src/lib/permissions.ts`, followed by `npm run db:seed:roles`.

## Testing

| Suite | Run | Notes |
| --- | --- | --- |
| Unit | `npm test` | No server needed |
| API | `npm run dev`, then `npm test` | Runs against the local server; skipped when none answers. `npm run test:prepare` opens membership applications in a test database so those flows run too. |
| Browser | `npm run test:e2e` | Builds the app and starts it on port 3200 with a fake Google/GitHub sign-in (only possible on localhost). Desktop for every spec; phone and tablet for the smoke pages. |

GitHub Actions (`Verify`) runs on every pull request:
- **secrets:** a gitleaks scan of every commit (reviewed false positives are in `.gitleaksignore`);
- **check:** typecheck, the API suite against a throwaway database, and a build;
- **e2e:** the Playwright browser tests (the report is uploaded when they fail).

Production data is never used. Make **Verify / check** and **Verify / e2e** required statuses in branch protection to block unverified merges.

## Accounts, roles and security

- **Sign-in:** email and password (bcrypt), Google or GitHub, with sessions stored in the database (the `cortex_session` cookie, 30 days, revocable). A sign-in from a new browser emails the owner.
- **Account linking:** Google and GitHub link to an existing account only through a verified email. Anyone who registered with someone else's email loses that account when the real owner signs in.
- **Two-factor login:** authenticator codes plus 10 recovery codes, for password and Google/GitHub sign-in alike. An admin with `role.assign` can reset it at `/admin/users` after confirming who is asking; the reset is audited and emailed.
- **Usernames** are the profile URL: 3–30 lowercase letters, numbers or hyphens. Reserved words are refused, and a username a team position still points at cannot be taken by someone else.
- **Private data:** contact details, membership answers and event answers are encrypted with `DATA_ENCRYPTION_KEY`. Losing the key makes that data unreadable, so keep a copy outside the repo.
- **Your data (India's DPDP Act):** every account can download its data and delete itself at `/dashboard/settings`. Deletion erases personal data, ends sessions, frees the email and vacates any team position. Published work stays, credited to "Deleted member". It is refused for the last administrative officer and for team leads until they hand over.
- **Hardening:** rate limits, a strict Content Security Policy that reports to `/api/csp-report`, an origin check on API writes, image file-type checks, and an audit log.

### Roles

| Role | Access |
| --- | --- |
| Administrator, President, Vice President, Faculty Coordinator | Full administration (when the account role is assigned; a title on the team page alone grants nothing) |
| Division Lead / Community Team Lead | Member features plus their division's roadmaps |
| Treasurer | Event registrations and waitlists |
| Community Member / Associate | Profile, project teams, writing, challenges, shared contact details |
| Learner | Profile, directory, discussions, saves and learning progress |

Roles are granted and revoked at `/admin/users`.

## Running the site (admin guide)

| Task | Where |
| --- | --- |
| Homepage, About and Join text, the membership-window switch | `/admin/website` |
| The team, by year | `/admin/leadership` (Team page) |
| Welcome-step and join-form questions | `/admin/settings` |
| Users: search by name, email or `@username`, edit profiles, grant roles, reset two-factor | `/admin/users` |
| Membership applications | `/admin/applications` |
| Events and registrations | `/admin/events` |
| Moderation, Problem Lab, research, taxonomy, media, announcements, emails | the matching `/admin/...` page |
| Audit log | `/admin/audit` |

**The team page**
- Each entry has a **team year**. The homepage shows the newest year that has already started. A team added for a future year appears on `/team` as *Upcoming* and takes over the homepage when its year begins.
- **Link a person by username** to use their profile's name, bio and links. The card back then shows **Visit profile**, and their profile shows the position as a tag. A card photo set on the entry stays even after linking.
- A title such as *Junior President* is display only. It does not create an account or grant access; grant roles separately at `/admin/users`.
- Create vacant positions before recruitment, and vacate a position to keep its slot visible. Vacating removes linked officer or division-lead access.

**Membership** is a selective pathway with auditions. Keep applications closed except when a session ends (third-year members move into fourth year) or a Community position falls vacant, and don't publish a speculative opening date.

## Releasing changes

1. Work on a branch and open a pull request. **Verify** must pass.
2. Merge into `main`. Vercel builds and deploys `main` automatically.

> **Merge from the `Cortex-Club` GitHub account.** The Vercel project is on the Hobby plan, which only deploys commits whose author belongs to the Vercel team. A merge made from a personal GitHub account shows as **Blocked** in Vercel and never goes live. See [Troubleshooting](#troubleshooting).

### When a pull request adds a database migration

New code that expects a new column fails until the migration has run, so the migration goes first:

1. **Back up:** Actions → **Back up production database** → Run workflow, and wait for it to pass.
2. **Migrate:** once the PR is merged, Actions → **Migrate production database** → Run workflow on `main`, typing `migrate production`. This takes about a minute.
3. Check that Vercel shows the new deployment as **Ready**, then open the changed pages.

Run step 2 right after merging; it finishes before Vercel's 2–3 minute build. Migrations here are additive (new columns and tables), so the site still running the old code is unaffected by them.

The migration workflow uses the `PRODUCTION_DATABASE_URL` secret on the `production` environment:
- it must be the Supabase **session pooler** URL (port 5432), not the 6543 transaction pooler the app uses, and not "Direct connection", which needs IPv6;
- restrict the environment to the `main` branch;
- the workflow refuses to run if the secret is missing, points at port 6543, or the database's migration history isn't baselined.

Never run destructive resets against Supabase.

### Admin password rotation

Update `ADMIN_EMAIL` and `ADMIN_PASSWORD` in Vercel. Then, from a trusted machine with a private `.env.production`, run `npm run admin:sync:production`. Changing the password ends that account's sessions. Builds never create or change admin accounts.

## Environment variables

Set these in Vercel → Project → Settings → Environment Variables, then redeploy. `.env.example` lists them all with notes. Never paste values into issues, chats, screenshots or this file.

| Variable | Needed | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes | Supabase **transaction pooler** URL (port 6543) for the running app |
| `DATA_ENCRYPTION_KEY` | Yes | 32 random bytes (base64) that encrypt private fields. Back it up; losing it loses that data. |
| `DATABASE_CA_CERT` | Production | Supabase's CA certificate (PEM, from Database settings → SSL configuration). The database connection always uses TLS for a remote host; with this set the server's certificate is verified as well. `
` escapes are accepted. |
| `DATABASE_SSL` | No | Set to `off` only to connect to a remote database without TLS (emergency use). |
| `APP_URL` | Yes | `https://www.cortexdce.club`: used in emails, metadata and sign-in callbacks |
| `CRON_SECRET` | Yes | Protects the daily cron endpoint |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` | For email | Verification, password reset and notifications |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Optional | "Continue with Google" ([setup](docs/oauth-setup.md)) |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | Optional | "Continue with GitHub" ([setup](docs/oauth-setup.md)) |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Optional | Input for `admin:sync:production` only |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | Local | The admin for a fresh local database |
| `GOOGLE_ANALYTICS_ID` | Optional | Loads only after cookie consent |
| `GOOGLE_SITE_VERIFICATION` | Optional | Google Search Console |
| `NEXT_PUBLIC_INTRO` | Optional | Intro animation: `session` (default), `always` or `off` |

OAuth callback URLs to register with Google and GitHub:
- `https://www.cortexdce.club/api/auth/oauth/google/callback`
- `https://www.cortexdce.club/api/auth/oauth/github/callback`

## Backups and restore

Backups run in the **private** repo `Cortex-Club/cortex-backups`, not here: this repo is public, and anyone signed in to GitHub can download a public repo's workflow artifacts. Its workflow runs **every Monday** at 03:17 UTC, and on demand from Actions. It works like this:
1. Dumps the app's `public` schema with `pg_dump` 17.
2. Encrypts the dump with AES-256 using `BACKUP_PASSPHRASE`.
3. Keeps it as a workflow artifact for 90 days, which is about 13 backups.

The dump is never stored unencrypted. Supabase's free plan keeps no restorable backups, so these are the copies to rely on.

`PRODUCTION_DATABASE_URL` (session pooler, port 5432, `?sslmode=require`) and `BACKUP_PASSPHRASE` are repository secrets of `cortex-backups`. Keep a copy of the passphrase in a password manager: without it no backup can be opened.

Restore into a scratch database first, never straight over production:

```bash
gpg --decrypt cortex.dump.gpg > cortex.dump          # asks for BACKUP_PASSPHRASE
pg_restore --no-owner --no-privileges --clean --if-exists -d "$SCRATCH_DATABASE_URL" cortex.dump
```

## Data retention

The daily cron (`/api/cron/email`, 06:00 UTC) sends queued email and deletes data that is no longer needed:

| Data | Kept for |
| --- | --- |
| Expired sessions, used or expired email links | Removed once dead |
| Event registrations (names, emails, answers) | 1 year after the event |
| Sent or failed outgoing emails | 90 days |
| Audit log | 2 years |

## Troubleshooting

| Symptom | Cause and fix |
| --- | --- |
| Vercel shows a deployment as **Blocked** | The commit's author isn't on the Vercel team (Hobby plan). Merge from the `Cortex-Club` account, or have the Vercel owner redeploy `main`. |
| The site errors right after a merge | A migration hasn't run. Run **Migrate production database** (see [Releasing changes](#releasing-changes)). |
| No Google or GitHub button on the login page | That provider's ID and secret aren't both set in Vercel, or the site wasn't redeployed after setting them. |
| Google says "redirect_uri_mismatch" | The callback URL registered with Google doesn't exactly match `APP_URL` + `/api/auth/oauth/google/callback` (`https`, `www`, no trailing slash). |
| Image uploads fail | Check that the latest migrations are applied; images are stored in the database. |
| A team card has no **Visit profile** button | The entry isn't linked to an account. The member signs up, then an admin links their username at `/admin/leadership`. |
| The local dev server stops on its own | Your machine ran low on memory. Close heavy apps, then run `npm run dev` again. |

## License

The source code is released under the [MIT License](LICENSE): you may use, copy, modify and share it, including in your own club or college project, as long as the copyright notice and licence text stay with it.

The licence covers the code only. The **CORTEX name, logo and brand assets** (including everything in `public/brand/`), photos of people, and content published on the site by members belong to CORTEX and their authors and are not licensed for reuse. If you build on this project, please use your own name and branding.
