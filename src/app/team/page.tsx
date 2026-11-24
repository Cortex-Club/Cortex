import type { Metadata } from "next";
import Link from "next/link";
import { currentTeamYear, teamYears } from "@/server/site";
import { getTeam } from "@/server/profiles";
import { TeamGrid } from "@/components/home/team-carousel";
import { Empty } from "@/components/ui/misc";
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
  const label = (y: number) => (y > now ? `${y} · Upcoming` : y === current ? `${y} · Current` : String(y));

  return (
    <>
      <PageHead eyebrow="People" title="The team">
        The people who run CORTEX each year. Tap a card to turn it over. {year > now && "This team takes over when its year begins."}
      </PageHead>
      <div className="container" style={{ paddingBottom: 80 }}>
        {years.length > 1 && (
          <nav className="tabs" aria-label="Team year">
            {years.map((y) => (
              <Link key={y} href={y === current ? "/team" : `/team?year=${y}`} aria-current={y === year ? "page" : undefined}>{label(y)}</Link>
            ))}
          </nav>
        )}
        {team.length ? <TeamGrid members={team} /> : <Empty>The {year} team will appear here once it is announced.</Empty>}
      </div>
      <SiteFooter />
    </>
  );
}
