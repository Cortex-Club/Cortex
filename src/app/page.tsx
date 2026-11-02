import Link from "next/link";
import { db } from "@/lib/db";
import { getViewer } from "@/lib/auth";
import { listPosts } from "@/server/posts";
import { listResources } from "@/server/routes/resources";
import { listRoadmaps } from "@/server/routes/roadmaps";
import { listProblems } from "@/server/routes/problems";
import { getDivisions, getLeadership, getSetting } from "@/server/site";
import { MazeC } from "@/components/brand/logo";
import { Robot } from "@/components/brand/robot";
import { Rail } from "@/components/site/rail";
import { PostCard, ProblemCard, ResourceCard, RoadmapCard } from "@/components/cards";
import { Arrow, Avatar, Empty } from "@/components/ui/misc";

export const dynamic = "force-dynamic";

function SectionHead({ id, eyebrow, title, blurb, href, cta }: { id?: string; eyebrow: string; title: string; blurb?: string; href?: string; cta?: string }) {
  return (
    <div className="section-head">
      <div>
        <span className="eyebrow">{eyebrow}</span>
        <h2 id={id} style={{ margin: 0 }}>{title}</h2>
        {blurb && <p style={{ marginTop: 12 }}>{blurb}</p>}
      </div>
      {href && <Link href={href} className="link">{cta} <Arrow /></Link>}
    </div>
  );
}

export default async function Home() {
  const viewer = await getViewer();
  const [hero, about, join, divisions, leadership, posts, featuredRes, roadmaps, problems, memberCount] = await Promise.all([
    getSetting("hero"),
    getSetting("about"),
    getSetting("join"),
    getDivisions(),
    getLeadership(),
    listPosts({ take: 3 }),
    listResources({ featured: true, take: 3 }, viewer?.id),
    listRoadmaps(viewer, { take: 3 }),
    listProblems(viewer, { take: 3 }),
    db.user.count({ where: { membershipStatus: "approved" } }),
  ]);
  const topLead = leadership.filter((l) => l.group === "leadership");
  const divLeads = leadership.filter((l) => l.group === "division_lead");
  const others = leadership.filter((l) => l.group === "member");

  return (
    <>
      <Rail />

      {/* ───────── Hero ───────── */}
      <section className="hero" id="top" aria-labelledby="hero-title">
        <div className="hero-bg" />
        <div className="hero-slash" />
        <div className="hero-slash thin" />
        <Robot />
        <div className="hero-tags" aria-hidden="true">{hero.tags.map((t) => <span key={t}>{t}</span>)}</div>
        <div className="container">
          <div className="hero-copy">
            <span className="eyebrow"><MazeC className="mono-c" /> AI &amp; Machine Learning Society</span>
            <h1 id="hero-title" className="hero-title">
              Beyond the<span className="red">Obvious.</span>
            </h1>
            <p className="hero-lead">{hero.intro}</p>
            <div className="hero-cta">
              <Link href="/#about" className="btn primary">Explore CORTEX <Arrow /></Link>
              <Link href="/join" className="btn">Join the Society</Link>
            </div>
            <div className="hero-pillars" aria-hidden="true"><span>Think</span>/<b>Explore</b>/<span>Build</span></div>
          </div>
        </div>
      </section>

      {/* ───────── About ───────── */}
      <section className="section" id="about" aria-labelledby="about-h">
        <div className="container about-grid">
          <div>
            <span className="eyebrow">About CORTEX</span>
            <h2 id="about-h">A society built around depth, not noise.</h2>
            <p className="muted" style={{ fontSize: "1.05rem" }}>{about.purpose}</p>
            <ul className="stack" style={{ padding: 0, listStyle: "none", marginTop: 28 }}>
              {about.activities.map((a) => (
                <li key={a} className="row" style={{ gap: 12 }}><span style={{ width: 18, height: 2, background: "var(--accent)", flex: "none" }} />{a}</li>
              ))}
            </ul>
            <div className="row" style={{ marginTop: 28 }}>
              <div className="stat"><b>{memberCount}</b><span>Members</span></div>
              <div className="stat"><b>3</b><span>Divisions</span></div>
            </div>
          </div>
          <div>
            {[["Mission", about.mission], ["Vision", about.vision], ["Philosophy", about.philosophy]].map(([k, v]) => (
              <div className="principle" key={k}><h3>{k}</h3><p>{v}</p></div>
            ))}
          </div>
        </div>
      </section>

      {/* ───────── Divisions ───────── */}
      <section className="section alt" id="divisions" aria-labelledby="div-h">
        <div className="container">
          <SectionHead id="div-h" eyebrow="Structure" title="Three divisions" blurb="Members collaborate across all three. Teams are never limited to one division." />
          <div className="grid c3">
            {divisions.map((d, i) => (
              <article key={d.id} className="card hover division-card">
                <div className="idx">0{i + 1}</div>
                <h3>{d.name}</h3>
                {d.tagline && <p className="small" style={{ color: "var(--accent)", fontWeight: 600, marginBottom: 8 }}>{d.tagline}</p>}
                <p className="muted small" style={{ margin: 0 }}>{d.description}</p>
                <Link className="link" style={{ display: "inline-block", marginTop: 16 }} href={`/members?division=${d.slug}`}>View members <Arrow /></Link>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ───────── Team ───────── */}
      <section className="section" id="team" aria-labelledby="team-h">
        <div className="container">
          <SectionHead id="team-h" eyebrow="People" title="Leadership & team" href="/members" cta="Member directory" />
          <h3 className="muted" style={{ fontSize: "0.72rem", letterSpacing: "0.2em" }}>Society leadership</h3>
          <div className="grid c3" style={{ marginBottom: 36 }}>
            {topLead.map((p) => <PersonCard key={p.id} p={p} />)}
          </div>
          {divLeads.length > 0 && (
            <>
              <h3 className="muted" style={{ fontSize: "0.72rem", letterSpacing: "0.2em" }}>Division leads</h3>
              <div className="grid c3" style={{ marginBottom: 36 }}>{divLeads.map((p) => <PersonCard key={p.id} p={p} />)}</div>
            </>
          )}
          {others.length > 0 && (
            <>
              <h3 className="muted" style={{ fontSize: "0.72rem", letterSpacing: "0.2em" }}>Team</h3>
              <div className="grid c3">{others.map((p) => <PersonCard key={p.id} p={p} />)}</div>
            </>
          )}
        </div>
      </section>

      {/* ───────── Insights ───────── */}
      <section className="section alt" id="insights" aria-labelledby="ins-h">
        <div className="container">
          <SectionHead id="ins-h" eyebrow="CORTEX Insights" title="Writing from members" blurb="Technical articles, with questions and answers in the open." href="/insights" cta="All articles" />
          {posts.items.length ? <div className="grid c3">{posts.items.map((p) => <PostCard key={p.id} post={p} />)}</div> : <Empty>The first articles are on their way.</Empty>}
        </div>
      </section>

      {/* ───────── Research Radar ───────── */}
      <section className="section" id="research" aria-labelledby="res-h">
        <div className="container">
          <SectionHead id="res-h" eyebrow="Research Radar" title="Worth your reading" blurb="Curated papers and engineering write-ups, linked to their original sources with our own summaries." href="/research" cta="Browse Radar" />
          {featuredRes.items.length ? <div className="grid c3">{featuredRes.items.map((r) => <ResourceCard key={r.id} r={r} viewer={viewer} />)}</div> : <Empty>Curated reading will appear here.</Empty>}
        </div>
      </section>

      {/* ───────── Learning Hub ───────── */}
      <section className="section alt" id="learn" aria-labelledby="learn-h">
        <div className="container">
          <SectionHead id="learn-h" eyebrow="Learning Hub" title="Structured roadmaps" blurb="Ordered stages, curated materials and personal progress tracking. Free to read; sign in to track your own progress." href="/learn" cta="All roadmaps" />
          {roadmaps.length ? <div className="grid c3">{roadmaps.map((r) => <RoadmapCard key={r.id} r={r} />)}</div> : <Empty>Roadmaps are being prepared.</Empty>}
        </div>
      </section>

      {/* ───────── Problem Lab ───────── */}
      <section className="section" id="problems" aria-labelledby="prob-h">
        <div className="container">
          <SectionHead id="prob-h" eyebrow="Problem Lab" title="Challenges worth solving" blurb="Member-proposed problems, reviewed by the society. Express interest, form a team and ship something real." href="/problems" cta="All challenges" />
          {problems.items.length ? <div className="grid c3">{problems.items.map((p) => <ProblemCard key={p.id} p={p} />)}</div> : <Empty>No challenges have been approved yet.</Empty>}
        </div>
      </section>

      {/* ───────── Join ───────── */}
      <section className="section alt" id="join" aria-labelledby="join-h">
        <div className="container grid c2" style={{ gap: 56, alignItems: "start" }}>
          <div>
            <span className="eyebrow">Join CORTEX</span>
            <h2 id="join-h">Become a member</h2>
            <p className="muted">Anyone can create an account and read, discuss and learn. Membership is how you start publishing, proposing challenges and building teams.</p>
            <div className="row" style={{ marginTop: 24 }}>
              <Link href="/join" className="btn primary">{viewer?.membership === "approved" ? "You are a member" : "Apply for membership"} <Arrow /></Link>
              {!viewer && <Link href="/register" className="btn">Create account</Link>}
            </div>
          </div>
          <div className="stack">
            <div className="card">
              <h3>Membership benefits</h3>
              <ul className="stack small" style={{ paddingLeft: 18, margin: 0 }}>{join.benefits.map((b) => <li key={b}>{b}</li>)}</ul>
            </div>
            <div className="card">
              <h3>How it works</h3>
              <ol className="stack small" style={{ paddingLeft: 18, margin: 0 }}>{join.process.map((b) => <li key={b}>{b}</li>)}</ol>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

function PersonCard({ p }: { p: { name: string; title: string; bio: string | null; photoUrl: string | null; githubUrl: string | null; xUrl: string | null; linkedinUrl: string | null; profileSlug: string | null } }) {
  return (
    <article className="card person">
      <Avatar name={p.name === "To be announced" ? "?" : p.name} src={p.photoUrl} size="md" />
      <div>
        <h3>{p.profileSlug ? <Link href={`/members/${p.profileSlug}`}>{p.name}</Link> : p.name}</h3>
        <div className="role">{p.title}</div>
        {p.bio && <p className="small muted" style={{ margin: "6px 0 0" }}>{p.bio}</p>}
        <div className="row small" style={{ gap: 10, marginTop: 6 }}>
          {p.githubUrl && <a href={p.githubUrl} target="_blank" rel="noopener noreferrer">GitHub</a>}
          {p.xUrl && <a href={p.xUrl} target="_blank" rel="noopener noreferrer">X</a>}
          {p.linkedinUrl && <a href={p.linkedinUrl} target="_blank" rel="noopener noreferrer">LinkedIn</a>}
        </div>
      </div>
    </article>
  );
}
