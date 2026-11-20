import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { getMember } from "@/server/profiles";
import { Avatar, fmtDate } from "@/components/ui/misc";
import { PROFILE_INTERESTS } from "@/lib/constants";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const m = await getMember(null, slug);
  return { title: m?.profile.name ?? "Profile", description: m?.profile.bio?.slice(0, 160) };
}

export default async function MemberPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const viewer = await getViewer();
  const m = await getMember(viewer, slug);
  if (!m) notFound();
  const p = m.profile;
  const isOwner = viewer?.slug === p.slug;
  const canSeeContact = !!viewer?.isMember;
  return (
    <div className="container" style={{ paddingTop: 56, paddingBottom: 80 }}>
      <div className="grid" style={{ gridTemplateColumns: "300px minmax(0,1fr)", gap: 48, alignItems: "start" }}>
        <aside className="card stack">
          <Avatar name={p.name} src={p.avatarUrl} size="lg" />
          <div>
            <h1 style={{ fontSize: "1.4rem", margin: "8px 0 2px" }}>{p.name}</h1>
            <p className="mono small muted" style={{ margin: "0 0 10px" }}>@{p.slug}</p>
            {p.titles.length > 0 && <div className="chips title-tags" style={{ marginBottom: 8 }}>{p.titles.map((t) => <span key={t} className="chip title-tag">{t}</span>)}</div>}
            <div className="chips">
              {p.isMember ? <span className="chip solid">Community member</span> : <span className="chip">Learner</span>}
            </div>
          </div>
          <dl className="small" style={{ margin: 0, display: "grid", gap: 8 }}>
            {p.division && <div><dt className="muted">Division</dt><dd style={{ margin: 0 }}>{p.division.name}</dd></div>}
            {p.branch && <div><dt className="muted">Branch</dt><dd style={{ margin: 0 }}>{p.branch}</dd></div>}
            {p.academicYear && <div><dt className="muted">Year</dt><dd style={{ margin: 0 }}>{p.academicYear}</dd></div>}
          </dl>
          <div className="row small">
            {p.githubUrl && <a href={p.githubUrl} target="_blank" rel="noopener noreferrer nofollow" className="link">GitHub ↗</a>}
            {p.xUrl && <a href={p.xUrl} target="_blank" rel="noopener noreferrer nofollow" className="link">X ↗</a>}
          </div>
          {/* Contact details are only present in `p.contact` when the owner enabled them AND the viewer is an approved member. */}
          {p.contact ? (
            <div className="small" style={{ borderTop: "1px solid var(--line)", paddingTop: 12 }}>
              <div className="muted" style={{ marginBottom: 4 }}>Contact{isOwner ? " (as members see it)" : ""}</div>
              {p.contact.email && <div><a href={`mailto:${p.contact.email}`} className="link">{p.contact.email}</a></div>}
              {p.contact.phone && <div>{p.contact.phone}</div>}
            </div>
          ) : (
            !isOwner && <p className="small muted" style={{ borderTop: "1px solid var(--line)", paddingTop: 12, margin: 0 }}>{canSeeContact ? "This member has not shared contact details." : "Contact details are visible to CORTEX members when shared by the owner."}</p>
          )}
          {isOwner && <Link href="/dashboard/settings/profile" className="btn sm">Edit profile</Link>}
        </aside>

        <div className="stack">
          {p.bio && <section><h2 style={{ fontSize: "0.85rem", letterSpacing: "0.2em" }}>About</h2><p style={{ whiteSpace: "pre-wrap" }}>{p.bio}</p></section>}
          {(p.skills.length > 0 || p.interests.length > 0) && (
            <section className="grid c2">
              {p.skills.length > 0 && <div><h2 style={{ fontSize: "0.85rem", letterSpacing: "0.2em" }}>Skills</h2><div className="chips">{p.skills.map((s) => <Link key={s} className="chip" href={`/members?skill=${encodeURIComponent(s)}`}>{s}</Link>)}</div></div>}
              {p.interests.length > 0 && <div><h2 style={{ fontSize: "0.85rem", letterSpacing: "0.2em" }}>Interests</h2><div className="chips">{p.interests.map((s) => {
                const known = PROFILE_INTERESTS.includes(s as (typeof PROFILE_INTERESTS)[number]);
                return <Link key={s} className="chip on" href={known ? `/members?scope=all&interest=${encodeURIComponent(s)}` : `/members?scope=all&skill=${encodeURIComponent(s)}`}>{s}</Link>;
              })}</div></div>}
            </section>
          )}
          <section>
            <h2 style={{ fontSize: "0.85rem", letterSpacing: "0.2em" }}>Articles</h2>
            {m.posts.length === 0 ? <p className="muted">No published articles yet.</p> : (
              <div className="stack">{m.posts.map((a) => <article key={a.slug} className="card hover"><h3 style={{ margin: 0 }}><Link href={`/insights/${a.slug}`}>{a.title}</Link></h3><div className="small muted">{fmtDate(a.publishedAt)}{a.category ? ` · ${a.category.name}` : ""}</div></article>)}</div>
            )}
          </section>
          <section>
            <h2 style={{ fontSize: "0.85rem", letterSpacing: "0.2em" }}>Teams &amp; projects</h2>
            {m.teams.length === 0 ? <p className="muted">Not part of any team yet.</p> : (
              <div className="grid c2">{m.teams.map((t) => <article key={t.slug} className="card hover"><h3 style={{ margin: 0 }}><Link href={`/teams/${t.slug}`}>{t.name}</Link></h3><div className="small muted">{t.role} · {t.status}</div></article>)}</div>
            )}
          </section>
        </div>
      </div>
      <style>{`@media (max-width: 860px){ .grid[style*="300px minmax"]{ grid-template-columns: 1fr !important; gap: 28px !important; } }`}</style>
    </div>
  );
}
