# CORTEX security and deployment audit

Audit date: 2026-11-04. Scope: tracked application code, Prisma schema/migrations, dependency manifest/lockfile, and local build/test results. This report does not claim a live Supabase or Vercel settings audit; the club's Chrome session was not available as a targetable window during this run.

## Changes made

| Finding | Change | Status |
| --- | --- | --- |
| Vulnerable installed versions of Next.js, Nodemailer, Zod, PostCSS, and `deepmerge-ts` | Updated compatible patched dependency ranges and regenerated the npm lockfile. | Verify with `npm audit` and the checks below. |
| Production build ran `admin:sync`, which could create/change an administrator and invalidate sessions during deployment | Removed admin synchronization from `npm run build`. The explicit `admin:sync:production` command remains for controlled bootstrap/rotation. | Fixed in source. |
| JSON API parsed unbounded request bodies before validation | Added a 1 MiB streaming cap before JSON parsing and returns explicit 400/413 responses. | Fixed in source. |
| Vercel file-system uploads are not durable between function instances/deploys | New uploads are stored in PostgreSQL; media reads prefer the DB and retain a legacy local-file fallback. Added an additive migration. | Code ready; production migration still required. |
| In-memory rate limits do not coordinate across serverless instances | Added a hashed-key, compare-and-swap database fixed-window limiter with expired-row cleanup and an in-memory rollout fallback. | Code ready; production migration still required. |
| Response headers lacked CSP and HSTS | Added CSP, one-year HSTS, and retained existing frame/content/referrer/permissions protections. | Fixed in source; verify response headers after deployment. |
| No operational documentation for setup/admin roles/secrets/migrations | Added repository README with environment variable names, admin roles/paths, safe setup and rollout instructions. | Added. |
| API integration suite silently skipped when no local server was up | Added a GitHub Actions workflow that provisions an isolated PostgreSQL service, seeds test data, opens applications only in that test DB, starts the app, runs the API suite, then builds. Added a regression assertion for the closed-admissions behavior. | Added; workflow result pending push. |
| Invalid `APP_URL` could break metadata and sitemap build collection | Added HTTP(S) URL validation and safe environment-specific canonical fallback shared by metadata, robots, sitemap and email links. | Fixed in source. |

## Deployment actions still required

1. Back up the production database and inspect `npm run db:migrate:status` against the intended Supabase project. The existing initial migration may need to be baselined if the database was originally created with `db push`; never force-reset production.
2. Once migration history is safe, apply `20261104000000_durable_uploads_rate_limits`. Verify media delivery, upload, database-backed limits, and Vercel response headers.
3. In Vercel, confirm `DATABASE_URL`, `APP_URL`, admin credentials, SMTP, and optional Google identifiers are set in the correct environments. Rotate any credential that was shared in chat or screenshots.
4. In Supabase, inspect database access controls, backup/PITR configuration, connection pooling, and whether direct database access is restricted to trusted operators. This repository uses Prisma server-side and contains no browser Supabase client; the live database's roles, grants, and network settings are outside this source audit.
5. Validate the GitHub repository's branch protection, required reviews, and secret scanning; these settings are not represented in source.

## Remaining limitations

- `script-src` allows `'unsafe-inline'` to support the current inline theme bootstrap and Next.js rendering. A nonce-based Content Security Policy would be stronger but requires nonce propagation through the app.
- Until the additive migration is applied, the persistent limiter and database media blobs fall back to the old process-local behavior. Existing uploads that lived only on an earlier Vercel function's local disk cannot be recovered; re-upload missing assets.
- The in-memory duplicate-post check remains per instance. The persistent request limiter covers the existing account/IP rate-limit call sites, but duplicate text detection is still a UX guard rather than a shared abuse control.
- Vercel HTTPS redirects and actual deployed headers, Supabase RLS/roles, Google Search Console ownership, SMTP deliverability, and analytics consent behavior must be confirmed in the live services.

## Verification record

Checks run locally for this revision:

- `npm audit`: zero vulnerabilities.
- `npm run typecheck`: passed.
- `npm test`: 15 passed; 21 API integration tests skipped because no test server was running. The new CI workflow is configured to run them against isolated PostgreSQL.
- `npm run build`: passed with an intentionally local-only, unavailable PostgreSQL URL. Prisma read attempts during static page generation logged connection warnings; they did not fail the build. Re-run in CI with its seeded PostgreSQL service to verify the real path.

For the exact commit, CI should record these checks automatically:

```powershell
npm audit
npm run typecheck
npm test
npm run build
```

Manual checks after deploying: sign in and sign out; open `/admin` with and without admin privileges; upload/read/delete a profile image; try an oversized JSON body; exceed a low-limit test endpoint in multiple requests; view the team gallery on desktop/mobile and with keyboard/reduced motion; verify HTTP redirects to HTTPS and inspect security response headers.

Dependency advisory references: [Zod GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5), [deepmerge-ts GHSA-ggr8-5vv4-36mx](https://github.com/advisories/GHSA-ggr8-5vv4-36mx), [Nodemailer security advisories](https://github.com/nodemailer/nodemailer/security/advisories). `npm audit` is the authoritative current check for the resolved lockfile.
