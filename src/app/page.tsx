import Link from "next/link";
import Image from "next/image";
import { ArrowRight, ArrowUpRight } from "@phosphor-icons/react/dist/ssr";
import { getViewer } from "@/lib/auth";
import { listResources } from "@/server/resources";
import { listRoadmaps } from "@/server/roadmaps";
import { listProblems } from "@/server/problems";
import { cachedAnonProblems, cachedAnonResources, cachedAnonRoadmaps, cachedCurrentTeam, cachedDivisions, cachedMemberCount, cachedMemories, cachedPosts, cachedSetting, cachedUpcomingEvents } from "@/server/public-data";
import { isPlaceholder, STAGE_LABEL } from "@/lib/constants";
import { Avatar, fmtDate } from "@/components/ui/misc";
import { Hero } from "@/components/home/hero";
import { Tagline } from "@/components/home/tagline";
import { Divisions } from "@/components/home/divisions";
import { TeamCarousel } from "@/components/home/team-carousel";
import { Statement } from "@/components/home/statement";
import { MemoryFeature, MemoryShelf } from "@/components/home/memory-shelf";
import { MemorySlider } from "@/components/home/memory-slider";
import { Reveal, SplitTitle } from "@/components/motion/reveal";
import { EventRow } from "@/components/ui/event-row";
import { SiteFooter } from "@/components/site/footer";

export const dynamic = "force-dynamic";

/** The opening of an excerpt for the pull quote: whole sentences, about two lines at most. */
const lead = (s: string) => { const m = s.match(/^.{20,170}?[.!?](?=\s|$)/); return m ? m[0] : s.length > 170 ? `${s.slice(0, 165).trimEnd()}…` : s; };


export default async function Home() {
  const viewer = await getViewer();
  const [hero, about, join, divisionSection, memorySetting, divisions, { year: teamYear, team }, posts, resources, roadmaps, problems, memberCount, events, memories] = await Promise.all([
    cachedSetting("hero"),
    cachedSetting("about"),
    cachedSetting("join"),
    cachedSetting("divisionSection"),
    cachedSetting("memories"),
    cachedDivisions(),
    cachedCurrentTeam(),
    cachedPosts({ take: 3 }),
    // Signed-in visitors see their own progress and access, so only anonymous views come from the shared cache.
    viewer ? listResources({ featured: true, take: 3 }, viewer.id) : cachedAnonResources({ featured: true, take: 3 }),
    viewer ? listRoadmaps(viewer, { take: 3 }) : cachedAnonRoadmaps({ take: 3 }),
    viewer ? listProblems(viewer, { take: 3 }) : cachedAnonProblems({ take: 3 }),
    cachedMemberCount(),
    cachedUpcomingEvents(4), // a calendar: strictly by date
    cachedMemories(8),
  ]);

  // Approved accounts, updating by itself, plus the number an admin adds by hand in Admin → Website → Hero.
  const members = Math.max(0, memberCount + hero.membersExtra);
  const post = posts.items[0];
  const resource = resources.items[0];
  const roadmap = roadmaps[0];
  const problem = problems.items[0];
  const principles = ([["Mission", about.mission], ["Vision", about.vision], ["Philosophy", about.philosophy]] as const).filter(([, v]) => !isPlaceholder(v));

  return (
    <>
      <Hero
        kicker={hero.kicker} title={hero.title} highlight={hero.highlight} intro={hero.intro} cta={hero.ctaLabel}
        members={members} divisions={divisions.length}
        nextEvent={events[0] ? { title: events[0].title, slug: events[0].slug, startsAt: events[0].startsAt.toISOString() } : null}
      />

      <Tagline words={["Think.", "Explore.", "Build."]} final="Beyond the obvious." />

      {/* About: sticky statement on the left, principles scroll past on the right. */}
      <section className="section about" id="about" data-scene="about" aria-labelledby="about-h">
        <div className="container about-grid" data-lean={principles.length ? undefined : ""}>
          <div className="about-sticky">
            <SplitTitle id="about-h" text={about.heading} />
            <Reveal><p className="about-purpose">{about.purpose}</p></Reveal>
            <Reveal delay={0.1}>
              <dl className="about-stats">
                <div><dt>Community members</dt><dd>{members}</dd></div>
                <div><dt>Divisions</dt><dd>{divisions.length}</dd></div>
              </dl>
            </Reveal>
          </div>
          <div className="about-principles">
            {principles.map(([k, v], i) => (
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
                  <EventRow e={e} />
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

      {/* Memories: a photo strip, one per past event. Switched on and off in Admin → Website. */}
      {memorySetting.show && memories.length > 0 && (
        <section className="section memories" id="memories" aria-labelledby="mem-h">
          <div className="container">
            <div className="section-top">
              <SplitTitle id="mem-h" text="Moments we kept" />
              <Link href="/memories" className="link">All memories <ArrowRight size={14} /></Link>
            </div>
          </div>
          <div className="mem-desk">
            <div className="container"><MemoryFeature memory={memories[0]} /></div>
            {memories.length > 1 && <MemoryShelf memories={memories.slice(1)} />}
          </div>
          <div className="mem-phone"><MemorySlider memories={memories} /></div>
        </section>
      )}

      <section className="team" id="team" data-scene="team" aria-labelledby="team-h">
        <TeamCarousel members={team} year={teamYear} />
      </section>

      {/* The platform: four tools, each showing its latest real item. */}
      <section className="section" id="explore" data-scene="explore" aria-labelledby="explore-h">
        <div className="container">
          <SplitTitle id="explore-h" text="A society that ships" className="explore-title" />
          <div className="bento">
            <Reveal className="bento-cell bento-insights">
              <Link href={post ? `/insights/${post.slug}` : "/insights"} className="bento-link">
                <div className="bento-media">
                  {post?.coverUrl ? <Image src={post.coverUrl} alt="" fill sizes="(max-width: 768px) 100vw, 55vw" /> : (
                    // No cover: the article's own opening, set as a pull quote on a dark plate.
                    <span className="bento-quote" aria-hidden="true">
                      <span className="bq-head"><span>{post?.category?.name ?? "Insights"}</span>{post?.publishedAt && <span>{fmtDate(post.publishedAt)}</span>}</span>
                      <span className="bq-mark">&ldquo;</span>
                      <span className="bq-text"><span>{lead(post?.excerpt ?? "Technical articles from members, with questions and answers in the open.")}</span></span>
                      {post && <span className="bq-by"><Avatar name={post.author.name} src={post.author.avatarUrl} />{post.author.name}<i>·</i>{post.comments} {post.comments === 1 ? "response" : "responses"}</span>}
                    </span>
                  )}
                </div>
                <div className="bento-copy">
                  <span className="label-mono">Insights</span>
                  <h3>{post?.title ?? "Writing from members"}</h3>
                  <span className="bento-go">Read the article <ArrowUpRight size={14} /></span>
                </div>
              </Link>
            </Reveal>
            <Reveal delay={0.05} className="bento-cell bento-research">
              <Link href="/research" className="bento-link">
                <span className="label-mono">Research Radar{resource ? ` · ${resource.topic}` : ""}</span>
                <h3>{resource?.title ?? "Curated papers and engineering write-ups"}</h3>
                {resource && <p className="bento-byline">{[resource.publisher, resource.readMinutes ? `${resource.readMinutes} min read` : null].filter(Boolean).join(" · ")}</p>}
                {resource?.summary && <p className="bento-summary">{resource.summary}</p>}
                <span className="bento-go">Browse the radar <ArrowUpRight size={14} /></span>
              </Link>
            </Reveal>
            <Reveal delay={0.1} className="bento-cell bento-learn">
              <Link href={roadmap ? `/learn/${roadmap.slug}` : "/learn"} className="bento-link">
                <span className="label-mono">Learning Hub</span>
                <h3>{roadmap?.title ?? "Structured roadmaps"}</h3>
                {roadmap && <>
                  {/* The route: one stop per stage, the line draws through them on hover. */}
                  <span className="bento-route" aria-hidden="true">{Array.from({ length: Math.min(roadmap.stages, 8) }, (_, k) => <i key={k} style={{ ["--k" as string]: k }} />)}</span>
                  <p className="bento-figure"><b>{roadmap.stages}</b> stages <b>{roadmap.topics}</b> topics</p>
                </>}
                <span className="bento-go">Start learning <ArrowUpRight size={14} /></span>
              </Link>
            </Reveal>
            <Reveal delay={0.15} className="bento-cell bento-problems">
              <Link href={problem ? `/problems/${problem.slug}` : "/problems"} className="bento-link">
                <span className="label-mono">Problem Lab</span>
                <h3>{problem?.title ?? "Challenges worth solving"}</h3>
                {problem && <>
                  <span className="bento-prob-meta"><span className="stage-mark" data-stage={problem.stage}>{STAGE_LABEL[problem.stage]}</span><span className="kind">{problem.difficulty}</span></span>
                  {problem.concepts.length > 0 && <span className="bento-concepts">{problem.concepts.slice(0, 3).map((c) => <span key={c}>{c}</span>)}</span>}
                  <p className="bento-byline">{[problem.interested ? `${problem.interested} interested` : "", problem.teams ? `${problem.teams} ${problem.teams === 1 ? "team" : "teams"}` : "No team yet"].filter(Boolean).join(" · ")}</p>
                </>}
                <span className="bento-go">Pick a challenge <ArrowUpRight size={14} /></span>
              </Link>
            </Reveal>
          </div>
        </div>
      </section>

      <Statement text="Read the paper. Then build the thing." />

      {/* Join */}
      <section className="join" id="join" data-scene="join" aria-labelledby="join-h">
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
      <SiteFooter />
    </>
  );
}
