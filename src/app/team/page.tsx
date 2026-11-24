import type { Metadata } from "next";
import Link from "next/link";
import { currentTeamYear, teamYears } from "@/server/site";
import { getTeam } from "@/server/profiles";
import { TeamGrid } from "@/components/home/team-carousel";
import { Empty } from "@/components/ui/misc";
import { isPlaceholder } from "@/lib/constants";
import { titleRank } from "@/lib/leadership";
import { PageHead } from "@/components/ui/page-head";
import { SiteFooter } from "@/components/site/footer";

export const metadata: Metadata = { title: "Team", description: "The people who run CORTEX, year by year: society leadership, division leads and team members." };
export const dynamic = "force-dynamic";

export default async function TeamPage({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const sp = await searchParams;
  const years = await teamYears();
  const now = new Date().getFullYear();
  const current = currentTeamYear(years, now);
  const asked = Number(sp.year);
  const year = years.includes(asked) ? asked : current;
  const team = years.length ? await getTeam(year) : [];
  // Seats still to be filled are a list of roles, not a row of empty portrait cards.
  const filled = team.filter((m) => !isPlaceholder(m.name));
  const open = team.filter((m) => isPlaceholder(m.name)).sort((a, b) => titleRank(a.title) - titleRank(b.title));
  const label = (y: number) => (y > now ? `${y} · Upcoming` : y === current ? `${y} · Current` : String(y));

  return (
    <>
      <PageHead eyebrow="People" title="The team">
        The people who run CORTEX each year.{filled.length > 0 && " Tap a card to turn it over."} {year > now && "This team takes over when its year begins."}
      </PageHead>
      <div className="container" style={{ paddingBottom: 80 }}>
        {years.length > 1 && (
          <nav className="tabs" aria-label="Team year">
            {years.map((y) => (
              <Link key={y} href={y === current ? "/team" : `/team?year=${y}`} aria-current={y === year ? "page" : undefined}>{label(y)}</Link>
            ))}
          </nav>
        )}
        {filled.length ? <TeamGrid members={filled} /> : !open.length && <Empty>The {year} team will appear here once it is announced.</Empty>}
        {open.length > 0 && (
          <section className="seats" aria-labelledby="seats-h">
            <h2 id="seats-h" className="label-head">Open seats</h2>
            <ul className="seats-list" role="list">
              {open.map((m, i) => <li key={`${m.title}-${i}`}><span className="seats-role">{m.title}</span>{m.division && <span className="seats-div">{m.division}</span>}</li>)}
            </ul>
            <p className="small muted">Filled through the next selection round. <Link href="/join" className="link">How joining works</Link></p>
          </section>
        )}
      </div>
      <SiteFooter />
    </>
  );
}
