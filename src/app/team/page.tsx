import type { Metadata } from "next";
import Link from "next/link";
import { currentTeamYear, teamYears } from "@/server/site";
import { getTeam } from "@/server/profiles";
import { TeamGrid } from "@/components/home/team-carousel";
import { Empty } from "@/components/ui/misc";
import { isPlaceholder } from "@/lib/constants";
import { titleRank } from "@/lib/leadership";
import { PageHead } from "@/components/ui/page-head";

export const metadata: Metadata = { title: "Our team", description: "Meet the people who run CORTEX at Dronacharya College of Engineering, year by year: society leadership, division leads and team members." };
export const dynamic = "force-dynamic";

export default async function TeamPage() {
  const years = await teamYears();
  const now = new Date().getFullYear();
  const current = currentTeamYear(years, now);
  const label = (y: number) => (y > now ? `${y} · Upcoming` : y === current ? `${y} · Current` : String(y));
  const teams = await Promise.all(years.map(async (year) => ({ year, members: await getTeam(year) })));

  return (
    <>
      <PageHead eyebrow="People" title="The team">
        The people who run CORTEX each year. Tap a card to turn it over.
      </PageHead>
      <div className="container" style={{ paddingBottom: 80 }}>
        {teams.length ? teams.map(({ year, members }) => {
          // Seats still to be filled are a list of roles, not a row of empty portrait cards.
          const filled = members.filter((m) => !isPlaceholder(m.name));
          const open = members.filter((m) => isPlaceholder(m.name)).sort((a, b) => titleRank(a.title) - titleRank(b.title));
          return <section key={year} className="team-year-section stack" aria-labelledby={`team-year-${year}`}>
            <h2 id={`team-year-${year}`} className="label-head">{label(year)}</h2>
            {filled.length ? <TeamGrid members={filled} /> : !open.length && <Empty>The {year} team will appear here once it is announced.</Empty>}
            {open.length > 0 && (
              <section className="seats" aria-labelledby={`seats-h-${year}`}>
                <h3 id={`seats-h-${year}`} className="label-head">Open seats</h3>
                <ul className="seats-list" role="list">
                  {open.map((m, i) => <li key={`${m.title}-${i}`}><span className="seats-role">{m.title}</span>{m.division && <span className="seats-div">{m.division}</span>}</li>)}
                </ul>
                <p className="small muted">Filled through the next selection round. <Link href="/join" className="link">How joining works</Link></p>
              </section>
            )}
          </section>;
        }) : <Empty>The team has not been announced yet.</Empty>}
      </div>
    </>
  );
}
