import Link from "next/link";
import Image from "next/image";
import { ArrowRight, ArrowUpRight } from "@phosphor-icons/react/dist/ssr";
import { db } from "@/lib/db";
import { getViewer } from "@/lib/auth";
import { listPosts } from "@/server/posts";
import { listResources } from "@/server/resources";
import { listRoadmaps } from "@/server/roadmaps";
import { listProblems } from "@/server/problems";
import { getDivisions, getLeadership, getSetting } from "@/server/site";
import { profileInclude, serializeProfile } from "@/server/profiles";
import { Robot } from "@/components/brand/robot";
import type { TeamShowcaseMember } from "@/components/site/team-showcase";
import { Hero } from "~/components/home/hero";
import { Tagline } from "~/components/home/tagline";
import { Divisions } from "~/components/home/divisions";
import { TeamGrid } from "~/components/home/team-grid";
import { Reveal, SplitTitle } from "~/components/motion/reveal";

export const dynamic = "force-dynamic";

const fmtDay = (d: Date, tz: string) => new Intl.DateTimeFormat("en-IN", { timeZone: tz, day: "2-digit" }).format(d);
const fmtMonth = (d: Date, tz: string) => new Intl.DateTimeFormat("en-IN", { timeZone: tz, month: "short" }).format(d);
const fmtTime = (d: Date, tz: string) => new Intl.DateTimeFormat("en-IN", { timeZone: tz, weekday: "short", hour: "numeric", minute: "2-digit" }).format(d);

export default async function Home() {
  const viewer = await getViewer();
  const [hero, about, join, divisionSection, divisions, leadership, posts, resources, roadmaps, problems, memberCount, events] = await Promise.all([
    getSetting("hero"),
    getSetting("about"),
    getSetting("join"),
    getSetting("divisionSection"),
    getDivisions(),
    getLeadership(),
    listPosts({ take: 3 }),
    listResources({ featured: true, take: 3 }, viewer?.id),
    listRoadmaps(viewer, { take: 3 }),
    listProblems(viewer, { take: 3 }),
    db.user.count({ where: { membershipStatus: "approved" } }),
    db.event.findMany({ where: { published: true, archived: false, startsAt: { gte: new Date() } }, orderBy: [{ featured: "desc" }, { startsAt: "asc" }], take: 4 }),
  ]);

  const slugs = [...new Set(leadership.map((p) => p.profileSlug).filter((s): s is string => !!s))];
  const rows = slugs.length ? await db.profile.findMany({ where: { slug: { in: slugs }, isPublic: true, user: { accountStatus: "active", emailVerifiedAt: { not: null } } }, include: profileInclude }) : [];
  const profiles = new Map(rows.map((p) => [p.slug, serializeProfile(p, null)]));
  const team: TeamShowcaseMember[] = leadership
    .filter((p) => (p.profileSlug ? profiles.has(p.profileSlug) : p.name.trim() && p.name.toLowerCase() !== "to be announced"))
    .map((p) => {
      const pr = p.profileSlug ? profiles.get(p.profileSlug) : undefined;
      return {
        id: p.id, name: pr?.name ?? p.name, title: p.title, sortOrder: p.sortOrder, bio: pr?.bio ?? p.bio,
        photoUrl: pr?.avatarUrl ?? p.photoUrl, githubUrl: pr?.githubUrl ?? p.githubUrl, xUrl: pr?.xUrl ?? p.xUrl, linkedinUrl: p.linkedinUrl,
        profileSlug: pr ? p.profileSlug : null, interests: pr?.interests ?? [], division: pr?.division?.name ?? p.division?.name ?? null,
        branch: pr?.branch ?? null, academicYear: pr?.academicYear ?? null,
      };
    });

  const post = posts.items[0];
  const resource = resources.items[0];
  const roadmap = roadmaps[0];
  const problem = problems.items[0];

  return (
    <>
      <Hero kicker={hero.kicker} title={hero.title} highlight={hero.highlight} intro={hero.intro} cta={hero.ctaLabel} robot={<Robot />} />

      <Tagline words={["Think.", "Explore.", "Build."]} final="Beyond the obvious." />

      {/* About: sticky statement on the left, principles scroll past on the right. */}
      <section className="section about" id="about" data-scene="about" aria-labelledby="about-h">
        <div className="container about-grid">
          <div className="about-sticky">
            <SplitTitle id="about-h" text={about.heading} />
            <Reveal><p className="about-purpose">{about.purpose}</p></Reveal>
            <Reveal delay={0.1}>
              <dl className="about-stats">
                <div><dt>Community members</dt><dd>{memberCount}</dd></div>
                <div><dt>Divisions</dt><dd>{divisions.length}</dd></div>
              </dl>
            </Reveal>
          </div>
          <div className="about-principles">
            {([["Mission", about.mission], ["Vision", about.vision], ["Philosophy", about.philosophy]] as const).map(([k, v], i) => (
              <Reveal key={k} delay={i * 0.05} className="principle">
                <h3>{k}</h3>
                <p>{v}</p>
              </Reveal>
            ))}
            <Reveal className="principle">
              <h3>What we do</h3>
              <ul className="about-activities">{about.activities.map((a) => <li key={a}>{a}</li>)}</ul>
            </Reveal>
          </div>
        </div>
      </section>

      <Divisions title={divisionSection.title} blurb={divisionSection.blurb} divisions={divisions} />

      {/* Events: an editorial calendar, the date set large. */}
      <section className="section" id="events" data-scene="events" aria-labelledby="events-h">
        <div className="container">
          <div className="section-top">
            <SplitTitle id="events-h" text="On the calendar" />
            <Link href="/events" className="link">All events <ArrowRight size={14} /></Link>
          </div>
          {events.length ? (
            <ol className="event-list">
              {events.map((e, i) => (
                <Reveal as="li" key={e.slug} delay={i * 0.05}>
                  <Link href={`/events/${e.slug}`} className="event-row">
                    <span className="event-date"><b>{fmtDay(e.startsAt, e.timezone)}</b><span>{fmtMonth(e.startsAt, e.timezone)}</span></span>
                    <span className="event-main"><span className="chip on">{e.category}</span><span className="event-title">{e.title}</span><span className="muted small">{e.summary}</span></span>
                    <span className="event-when mono small">{fmtTime(e.startsAt, e.timezone)}</span>
                    <ArrowUpRight className="event-arrow" size={22} aria-hidden="true" />
                  </Link>
                </Reveal>
              ))}
            </ol>
          ) : (
            <Reveal className="empty-cal">
              <p>No dates are published yet. Talks, workshops and society sessions appear here as soon as they are scheduled.</p>
              <Link className="btn sm" href="/events">See past events</Link>
            </Reveal>
          )}
        </div>
      </section>

      <section className="section" id="team" data-scene="team" aria-labelledby="team-h">
        <div className="container">
          <div className="section-top">
            <SplitTitle id="team-h" text="The people behind it" />
            <Link href="/members" className="link">Member directory <ArrowRight size={14} /></Link>
          </div>
          <TeamGrid members={team} />
        </div>
      </section>

      {/* The platform: four tools, each showing its latest real item. */}
      <section className="section" id="explore" data-scene="explore" aria-labelledby="explore-h">
        <div className="container">
          <SplitTitle id="explore-h" text="A society that ships" className="explore-title" />
          <div className="bento">
            <Reveal className="bento-cell bento-insights">
              <Link href={post ? `/insights/${post.slug}` : "/insights"} className="bento-link">
                <div className="bento-media">
                  {post?.coverUrl ? <Image src={post.coverUrl} alt="" fill sizes="(max-width: 768px) 100vw, 55vw" /> : <span className="bento-media-fallback" />}
                </div>
                <div className="bento-copy">
                  <span className="label-mono">Insights</span>
                  <h3>{post?.title ?? "Writing from members"}</h3>
                  <p className="muted small">{post?.excerpt ?? "Technical articles, with questions and answers in the open."}</p>
                </div>
              </Link>
            </Reveal>
            <Reveal delay={0.05} className="bento-cell bento-research">
              <Link href="/research" className="bento-link">
                <span className="label-mono">Research Radar</span>
                <h3>{resource?.title ?? "Curated papers and engineering write-ups"}</h3>
                {resource && <p className="muted small">{resource.publisher}</p>}
                <span className="bento-go">Browse the radar <ArrowUpRight size={14} /></span>
              </Link>
            </Reveal>
            <Reveal delay={0.1} className="bento-cell bento-learn">
              <Link href={roadmap ? `/learn/${roadmap.slug}` : "/learn"} className="bento-link">
                <span className="label-mono">Learning Hub</span>
                <h3>{roadmap?.title ?? "Structured roadmaps"}</h3>
                {roadmap && <p className="bento-figure"><b>{roadmap.stages}</b> stages <b>{roadmap.topics}</b> topics</p>}
                <span className="bento-go">Start learning <ArrowUpRight size={14} /></span>
              </Link>
            </Reveal>
            <Reveal delay={0.15} className="bento-cell bento-problems">
              <Link href={problem ? `/problems/${problem.slug}` : "/problems"} className="bento-link">
                <span className="label-mono">Problem Lab</span>
                <h3>{problem?.title ?? "Challenges worth solving"}</h3>
                {problem && <p className="muted small">{problem.interested} interested, {problem.teams} {problem.teams === 1 ? "team" : "teams"}</p>}
                <span className="bento-go">Pick a challenge <ArrowUpRight size={14} /></span>
              </Link>
            </Reveal>
          </div>
        </div>
      </section>

      {/* Join */}
      <section className="join" id="join" data-scene="join" aria-labelledby="join-h">
        <div className="marquee" aria-hidden="true">
          <div className="marquee-track">{Array.from({ length: 2 }, (_, k) => <span key={k}>Think <i>/</i> Explore <i>/</i> Build <i>/</i> Think <i>/</i> Explore <i>/</i> Build <i>/</i>&nbsp;</span>)}</div>
        </div>
        <div className="container join-grid">
          <div>
            <SplitTitle id="join-h" text={join.heading} />
            <Reveal><p className="muted join-intro">{join.intro}</p></Reveal>
            <Reveal delay={0.1} className="row" >
              {join.applicationsOpen
                ? <Link href="/join" className="btn primary">{viewer?.membership === "approved" ? "You are a member" : "Apply for membership"} <ArrowRight className="btn-arrow" size={16} /></Link>
                : <p className="small muted join-closed">Applications open after a session ends, or when a Community position becomes vacant. Selection includes auditions.</p>}
              {!viewer && <Link href="/register" className="btn">Create account</Link>}
            </Reveal>
          </div>
          <div className="join-lists">
            <Reveal>
              <h3>Membership benefits</h3>
              <ul>{join.benefits.map((b) => <li key={b}>{b}</li>)}</ul>
            </Reveal>
            <Reveal delay={0.08}>
              <h3>How it works</h3>
              <ol>{join.process.map((b) => <li key={b}>{b}</li>)}</ol>
            </Reveal>
          </div>
        </div>
      </section>
    </>
  );
}
