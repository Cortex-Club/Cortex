# App premium pass: dashboard, sidebar and admin

**Goal.** Make the signed-in side (dashboard, settings, admin) feel as premium as the public site, and remove what reads as template-made. Keep the CORTEX look: dark, editorial and precise, with GSAP motion.

**Decisions (from the owner, 24 Nov 2026)**
- **Dashboard:** personal content plus a short "Needs you" list written as sentences. Admin numbers live on /admin only.
- **Admin editing:** each record gets its own edit page (`/admin/events/[id]`) with a sectioned form and a sticky Save bar. Lists stay lean.
- **Colour:** quieter and mostly black. Red is a small accent only (active item, primary button, one mark). Glows are reduced to a faint edge vignette.
- **Motion:** subtle and fast with GSAP. Content enters once (about 0.4s), panels open smoothly, numbers count up once, and save confirmations animate. Everything is honoured off under `prefers-reduced-motion`.

**Rules for every phase**
- No green success states. Success is shown as bold ink plus "Saved" or "Submitted".
- No new pills. Status is shown as a small dot plus a plain word.
- Mono type only for data such as dates, IDs and counts. It is never used for labels.
- `npx tsc --noEmit` must pass, and the unit tests must pass.
- Test only on dev :3000, never with a local `next start` (that would hit the production database).
- Commit once per phase.

---

## Phase 0: Foundations
1. **`Status` component** (`src/components/ui/status.tsx`): renders as `● Published`. It has a few tones: `live` (accent dot), `muted` (grey) and `warn`. Use it in place of `.chip` status pills in the admin and dashboard.
2. **Stop the sideways jump:** add `scrollbar-gutter: stable` on `html`, so the nav stops shifting when the scrollbar appears.
3. **App column:** in `.app-main`, align content to the sidebar (left) with a fixed gutter, so the 280px empty gap is gone. Max width stays 1100px.
4. **`AppHeader` component:** title, a one-line description and optional actions, used the same way on every dashboard and admin page. Drop the mixed eyebrows. Long rule text moves into a `<details>` labelled "How this works".

## Phase 1: Shell and sidebar
1. **2FA warning:** show it only on /admin overview, as one quiet line with a link. Remove the red banner from every page.
2. **Sidebar:** change "Roadmaps ↗" to "Roadmaps" with a small external icon. The active item gets a thin accent bar instead of a filled block. Counts become plain numerals.
3. **Role badges:** the star and red fill go. The role is shown as a small caps word with a dot (`● Administrator`).

## Phase 2: Dashboard (/dashboard)
1. **Header:** avatar, name, @handle and role words, with one "View profile" action.
2. **"Needs you" list:** sentences with a link, such as "2 applications are waiting for review →", "Verify your email →" and "Finish your profile (14%) →". It is hidden when empty.
3. **Personal numbers:** one small summary line that shows only counts above zero, for example "2 roadmaps saved · 5 topics done". If everything is zero, the line disappears and the panels' empty lines do the work.
4. **Admin tiles are removed** from the dashboard. "Administration →" stays in the sidebar.
5. **Panels** (learning, events, activity, saved): quieter headings and real empty states.

## Phase 3: Admin overview (/admin)
1. **"Needs you" list** first. This uses the same component as the dashboard.
2. **Key numbers** as one ruled row: accounts, members, published articles, active teams and upcoming events. Zeros are hidden and numbers count up once (GSAP).
3. **Audit log as sentences:** for example "Riya Sharma created an account · 2h ago". Actor names come from a join, and each action gets a readable verb (with a map for the known actions). Relative time is shown for today. The red bullet timeline is replaced by quiet rows.

## Phase 4: Events admin
1. **`/admin/events`:** a table with title, date, registrations and status (dots). It has a "New event" button, and each row links to its edit page.
2. **`/admin/events/new` and `/admin/events/[id]`:** a form split into sections (Basics, Time and place, Registration, Media and memories, Visibility). There is a sticky Save bar at the bottom, plus Archive and "Open public page" in the header. The registration roster gets its own section.
3. **Form fixes:**
   - Text areas honour `rows`, so the description box is 5 lines tall.
   - Photo remove buttons are always visible (dark chip).
   - The photo help text describes the strip, not a "folder".
   - Styled "No file selected" text.

## Phase 5: Other admin lists
- **Records** (Announcements, Research Radar, Team page/leadership): same list plus edit page pattern where the forms are long. Short ones keep an inline panel, tidied.
- **Settings-style pages** (Homepage, Platform settings): keep the sections, with the same section style as Profile settings (label on the left, fields on the right).
- **Users & roles:** a dense table with name and handle, email, membership, role, account status and last active. Each row opens a detail drawer or page for actions.
- **Applications:**
  - A structured review layout: applicant header, answers grouped by step, and empty answers hidden.
  - A sticky Approve/Reject bar.
  - Investigate why the roll-number answer shows motivation text.

## Phase 6: Colour and gradients (site-wide)
1. **Background shader:** lower the red glow to a faint edge vignette, with a near-black base.
2. **Public site oxblood washes:** the bento research cell, statement, memories duotone and division plates get toned down. Red stays only as a mark.
3. **Check light theme parity:** the same accents with no muddy pinks.

## Phase 7: Motion (GSAP, subtle)
1. **App page enter:** `.app-main > *` fades and rises 8px with a 0.04s stagger, once per navigation.
2. **Count-up** for key numbers on first view.
3. **Smooth open/close** for `<details>` panels (height tween).
4. **Save confirmation:** the button label crossfades to "Saved".
5. **Reduced motion:** all of it is skipped.

## Phase 8: Verify
1. Run tsc and the unit tests. Run the e2e smoke test against dev if it is available.
2. Take screenshots of each page in dark and light themes, and on mobile (390px).
3. Run a security review before the PR. The admin routes change: the new event edit pages must keep `event.manage` and `event.registrations.view` checks.
