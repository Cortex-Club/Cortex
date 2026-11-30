import sitemap from "@/app/sitemap";
import { appUrl } from "@/lib/utils";

/**
 * IndexNow (https://www.indexnow.org): tells Bing, Yandex and the other participating engines (and so ChatGPT search
 * and Copilot) about changed pages right away instead of waiting for a recrawl. The key is public by design; the
 * engines check it against /<key>.txt in public/.
 */
export const INDEXNOW_KEY = "bddb14a1e75bff51f2226a48bbf4161b";

/** Sitemap URLs whose lastModified is at or after `since`. */
export const changedSince = (entries: { url: string; lastModified?: string | Date }[], since: number) =>
  entries.filter((e) => e.lastModified && new Date(e.lastModified).getTime() >= since).map((e) => e.url);

/**
 * Submit the public pages changed in the last two minutes. Called after every successful API write, so it reuses the
 * sitemap's own rules for what is public rather than knowing about each route.
 * ponytail: rebuilds the sitemap on each write; fine at this size, keep a change log if writes get frequent.
 */
export async function submitRecentChanges() {
  const urlList = changedSince(await sitemap(), Date.now() - 2 * 60_000);
  if (!urlList.length) return;
  const base = appUrl();
  const res = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host: new URL(base).host, key: INDEXNOW_KEY, keyLocation: `${base}/${INDEXNOW_KEY}.txt`, urlList }),
  });
  if (!res.ok && res.status !== 202) console.error("IndexNow submit failed", res.status, await res.text().catch(() => ""));
}
