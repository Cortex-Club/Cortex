export type GitHubDay = { date: string; level: number; contributions: number };
export type GitHubCalendar = { login: string; days: GitHubDay[]; total: number };

const LOGIN = /^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?$/i;
const attribute = (html: string, name: string) => html.match(new RegExp(`\\b${name}="([^"]*)"`, "i"))?.[1] ?? "";

function githubLogin(profileUrl: string) {
  try {
    const url = new URL(profileUrl);
    if (!/^https?:$/.test(url.protocol) || !["github.com", "www.github.com"].includes(url.hostname.toLowerCase())) return null;
    const login = decodeURIComponent(url.pathname.split("/").filter(Boolean)[0] ?? "");
    return LOGIN.test(login) ? login : null;
  } catch {
    return null;
  }
}

export function parseGitHubCalendar(html: string, login: string): GitHubCalendar | null {
  const tooltipCounts = new Map<string, number>();
  for (const tooltip of html.match(/<tool-tip\b[^>]*>[\s\S]*?<\/tool-tip>/gi) ?? []) {
    const target = attribute(tooltip, "for");
    const label = tooltip.replace(/<[^>]*>/g, " ");
    const count = label.match(/([\d,]+)\s+contributions?/i)?.[1]?.replaceAll(",", "");
    if (target && count) tooltipCounts.set(target, Number(count));
  }
  const cells = html.match(/<td\b(?=[^>]*\bclass="[^"]*\bContributionCalendar-day\b)[^>]*>/gi) ?? [];
  const days = cells.flatMap((cell): GitHubDay[] => {
    const date = attribute(cell, "data-date");
    const levelText = attribute(cell, "data-level");
    const level = Number(levelText);
    const id = attribute(cell, "id");
    const label = attribute(cell, "aria-label");
    const countText = attribute(cell, "data-count") || label.match(/([\d,]+)\s+contributions?/i)?.[1]?.replaceAll(",", "") || "";
    const count = countText ? Number(countText) : tooltipCounts.get(id) ?? 0;
    if (!/^\d$/.test(levelText) || level > 4 || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return [];
    return [{ date, level, contributions: Number.isFinite(count) ? count : 0 }];
  }).sort((a, b) => a.date.localeCompare(b.date));
  if (days.length < 200) return null;
  return { login, days, total: days.reduce((sum, day) => sum + day.contributions, 0) };
}

export async function getGitHubContributions(profileUrl?: string | null): Promise<GitHubCalendar | null> {
  if (!profileUrl) return null;
  const login = githubLogin(profileUrl);
  if (!login) return null;
  try {
    const response = await fetch(`https://github.com/users/${encodeURIComponent(login)}/contributions`, {
      headers: { Accept: "text/html", "User-Agent": "CORTEX-profile-calendar" },
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return null;
    return parseGitHubCalendar(await response.text(), login);
  } catch {
    return null;
  }
}
