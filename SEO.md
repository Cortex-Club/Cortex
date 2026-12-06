# SEO and Google Search appearance

How https://www.cortexdce.club presents itself to search engines, and what to do outside the code.

## What Google sees

| Page | Title in results | Indexed |
| --- | --- | --- |
| `/` | CORTEX \| The AI Society of Dronacharya College of Engineering | yes |
| `/about` | About CORTEX · CORTEX DCE (mission, divisions, contact) | yes |
| `/events` | Events · CORTEX DCE | yes |
| `/teams` | Project teams · CORTEX DCE | yes |
| `/team` | Our team · CORTEX DCE | yes |
| `/memories` | Memories · CORTEX DCE (photo gallery) | yes |
| `/join` | Join CORTEX · CORTEX DCE | yes |
| `/login` | Sign in · CORTEX DCE | yes (links not followed) |
| `/articles`, `/research`, `/learn`, `/members` | section pages | yes |
| `/admin/*`, `/dashboard/*`, `/api/*` | — | blocked in robots.txt |

All other pages use the title template `%s · CORTEX DCE` from `src/app/layout.tsx`. Each page gets a canonical URL plus Open Graph and X tags generated from its own title and description. The share image comes from `src/app/opengraph-image.tsx`.

## Sitelinks

Google picks sitelinks itself; no markup forces them. What helps:

- **One real URL per section.** About used to be only `/#about`, and Google can't use a fragment link as a sitelink, so About now has its own page at `/about`. Contact lives on that page (`/about#get-in-touch`) and in the footer of every page. There is no separate thin contact page.
- **Consistent internal links.** The nav and footer link to `/about`, `/events`, `/teams`, `/team`, `/memories`, `/join` and `/login` from every page.
- **Clear, unique titles and descriptions** for each section (above).
- **Time and branded searches.** Sitelinks usually appear only after the site ranks first for "cortex dce" and similar searches.

No sitelinks search box markup (`SearchAction`): Google retired that feature.

## Structured data (JSON-LD)

| Where | Type | Source |
| --- | --- | --- |
| Every page | `Organization` (`/#org`): name CORTEX, alternate names (CORTEX DCE, The AI Society of DCE, Cortex AI Club, …), logo, social profiles, parent `CollegeOrUniversity` Dronacharya College of Engineering | `src/components/seo/json-ld.tsx` |
| Every page | `WebSite` (`/#site`) | `src/app/layout.tsx` |
| `/about` | `AboutPage` → the Organization | `src/app/about/page.tsx` |
| Detail pages (events, articles, learn, memories, teams) | `BreadcrumbList` | `src/components/seo/breadcrumbs.tsx` |
| `/events/[slug]` | `Event` | that page |
| `/articles/[slug]` | `Article` | that page |
| `/learn/[slug]` | `Course` | that page |

Everything comes from real site data. Nothing has been made up: no ratings, no review counts, no addresses beyond the college's city. `ContactPage` is not used because there is no standalone contact page.

## Google Search Console setup (one-time, by an owner)

1. Go to https://search.google.com/search-console, then **Add property** → **Domain** → `cortexdce.club`.
2. Verify the domain in one of two ways:
   - **DNS (recommended):** add the TXT record Google shows at your domain registrar.
   - **HTML tag:** copy only the `content` value of the meta tag Google gives you. In Vercel → Project → Settings → Environment Variables, set `GOOGLE_SITE_VERIFICATION` to that value for Production, then redeploy. The layout outputs the tag automatically. For Bing, use `BING_SITE_VERIFICATION` the same way.
3. **Sitemaps** → submit `https://www.cortexdce.club/sitemap.xml`. If it stays on "Couldn't fetch" with no "Last read" date even though the file opens fine, Google has stopped retrying that entry: submit it under a new address such as `sitemap.xml?v=2` (same file), then remove the old row. That is how it was fixed on 6 Dec 2026.
4. **URL inspection** → inspect `/`, `/about`, `/events`, `/teams`, `/team`, `/memories` and `/join`, then click **Request indexing** for each.
5. Watch these each week:
   - **Pages** (indexing errors);
   - **Performance** (queries such as "cortex dce" and "cortex dronacharya");
   - **Enhancements** (breadcrumbs, events).

Indexing and sitelinks take days to weeks. Nothing in the code can make them happen faster.

## Deployment checklist

- [ ] `npx tsc --noEmit -p .` passes and CI is green.
- [ ] After the deploy, open `https://www.cortexdce.club/about`. It loads, and the page source has `<link rel="canonical" href="https://www.cortexdce.club/about">`.
- [ ] `https://www.cortexdce.club/sitemap.xml` lists `/about` and `/login`.
- [ ] `https://www.cortexdce.club/robots.txt` still blocks `/admin/`, `/dashboard/` and `/api/`.
- [ ] Run https://search.google.com/test/rich-results on `/`, `/about` and one event page. They show Organization, Breadcrumb and Event with no errors.
- [ ] Share `/about` in a chat app: the preview shows the CORTEX image and title.
- [ ] Complete the Search Console steps above.

## Known limitations

- **Apex domain redirects (expected).** `http://cortexdce.club` takes two hops: Vercel first upgrades every domain to HTTPS on the same host (automatic, can't be changed), then the Vercel domain setting sends `cortexdce.club` to `https://www.cortexdce.club`. This is the shortest possible chain and the standard secure order. Nothing to fix.
- **Unknown slugs.** For example `/events/does-not-exist`. Because the page streams, it returns HTTP 200 instead of 404. It carries `noindex`, so Google won't index it, but Search Console may list it as a "soft 404".
- **No production Lighthouse here.** Measure Core Web Vitals in Search Console (**Core Web Vitals** report) or PageSpeed Insights once the site has traffic.
- **Fill in the location.** If the contact location in Admin → Site content is empty, `/about` leaves it out. Setting it adds local context for search engines.
