import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarCheck, ChatsCircle, GithubLogo, LinkedinLogo, Path, PencilLine, Trophy, UsersThree, XLogo } from "@phosphor-icons/react/ssr";
import { getViewer } from "@/lib/auth";
import { getMember } from "@/server/profiles";
import { activityGrid, memberActivity, type Badge } from "@/server/member-activity";
import { Avatar, fmtDate } from "@/components/ui/misc";
import { PROFILE_INTERESTS } from "@/lib/constants";
import { RoleBadge, VerifiedTick } from "@/components/ui/role-badge";
import { JsonLd, ORG, abs } from "@/components/seo/json-ld";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const m = await getMember(null, slug);
  if (!m) return { title: "Profile" };
  const p = m.profile;
  // Profiles without a bio still need their own description, not the site-wide default.
  const role = p.titles[0] ?? (p.isMember ? "Member" : "Learner");
  return { title: p.name, description: (p.bio || `${p.name}, ${role} at CORTEX, the AI society of Dronacharya College of Engineering.${p.division ? ` ${p.division.name} division.` : ""}`).slice(0, 160), openGraph: { type: "profile" } };
}

const BADGE_ICON: Record<Badge["icon"], typeof PencilLine> = { pen: PencilLine, chat: ChatsCircle, trophy: Trophy, path: Path, calendar: CalendarCheck, team: UsersThree };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export default async function MemberPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const viewer = await getViewer();
  const m = await getMember(viewer, slug); // decides whether this profile may be shown at all
  if (!m) notFound();
  const p = m.profile;
  const isOwner = viewer?.slug === p.slug;
  const a = (await memberActivity(slug, isOwner))!; // learning progress and events count only for the owner
  const canSeeContact = !!viewer?.isMember;
  const cells = activityGrid(a.days);
  // Month labels: the column where each month's first Sunday falls.
  const months = cells.flatMap((c, i) => (i % 7 === 0 && Number(c.date.slice(8)) <= 7 ? [{ col: i / 7, label: MONTHS[Number(c.date.slice(5, 7)) - 1] }] : []));

  return (
    <div className="profile">
      <div className="profile-banner" aria-hidden="true" />
      <div className="container profile-grid">
        <aside className="profile-side">
          <Breadcrumbs trail={[["Members", "/members"]]} />
          {/* Only what the page shows everyone: no contact details. */}
          <JsonLd data={{ "@type": "ProfilePage", url: abs(`/members/${p.slug}`), mainEntity: {
            "@type": "Person", name: p.name, url: abs(`/members/${p.slug}`), ...(p.bio && { description: p.bio }), ...(p.avatarUrl && { image: abs(p.avatarUrl) }),
            ...(p.titles[0] && { jobTitle: p.titles[0] }), memberOf: { "@id": ORG["@id"] },
            ...([p.githubUrl, p.xUrl, p.linkedinUrl].some(Boolean) && { sameAs: [p.githubUrl, p.xUrl, p.linkedinUrl].filter(Boolean) }),
          } }} />
          <Avatar name={p.name} src={p.avatarUrl} size="xl" />
          <h1><span>{p.name}</span>{p.isMember && <VerifiedTick size={20} />}</h1>
          <p className="profile-handle mono">@{p.slug}</p>
          {(p.titles.length > 0 || !p.isMember) && (
            <div className="chips">
              {p.titles.map((t) => <RoleBadge key={t} tier="lead">{t}</RoleBadge>)}
              {!p.isMember && <RoleBadge tier="learner">Learner</RoleBadge>}
            </div>
          )}
          {p.bio && <p className="profile-bio">{p.bio}</p>}
          {isOwner && <Link href="/dashboard/settings/profile" className="btn sm profile-edit">Edit profile</Link>}

          <ul className="profile-facts small">
            {p.division && <li><span className="muted">Division</span>{p.division.name}</li>}
            {p.branch && <li><span className="muted">Branch</span>{p.branch}</li>}
            {p.academicYear && <li><span className="muted">Year</span>{p.academicYear}</li>}
            <li><span className="muted">Joined</span>{a.joined.toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "Asia/Kolkata" })}</li>
          </ul>

          {(p.githubUrl || p.xUrl || p.linkedinUrl) && (
            <div className="profile-links small">
              {p.githubUrl && <a href={p.githubUrl} target="_blank" rel="noopener noreferrer nofollow" className="link"><GithubLogo size={16} aria-hidden="true" /> {p.githubUrl.replace(/^https?:\/\/(www\.)?/, "")}</a>}
              {p.xUrl && <a href={p.xUrl} target="_blank" rel="noopener noreferrer nofollow" className="link"><XLogo size={16} aria-hidden="true" /> {p.xUrl.replace(/^https?:\/\/(www\.)?/, "")}</a>}
              {p.linkedinUrl && <a href={p.linkedinUrl} target="_blank" rel="noopener noreferrer nofollow" className="link"><LinkedinLogo size={16} aria-hidden="true" /> {p.linkedinUrl.replace(/^https?:\/\/(www\.)?/, "")}</a>}
            </div>
          )}

          {a.badges.length > 0 && (
            <section className="profile-badges" aria-labelledby="badges-h">
              <h2 id="badges-h">Badges</h2>
              <ul>
                {a.badges.map((b) => {
                  const Icon = BADGE_ICON[b.icon];
                  return <li key={b.key} title={b.detail}><span className="badge-icon"><Icon size={18} aria-hidden="true" /></span><span><b>{b.name}</b><span className="small muted">{b.detail}</span></span></li>;
                })}
              </ul>
            </section>
          )}

          {/* Contact details are only present in `p.contact` when the owner enabled them AND the viewer is an approved member. */}
          <div className="profile-contact small">
            {p.contact ? (
              <>
                <span className="muted">Contact{isOwner ? " (as members see it)" : ""}</span>
                {p.contact.email && <a href={`mailto:${p.contact.email}`} className="link">{p.contact.email}</a>}
                {p.contact.phone && <span>{p.contact.phone}</span>}
              </>
            ) : !isOwner && <span className="muted">{canSeeContact ? "This member has not shared contact details." : "Contact details are visible to CORTEX members when shared by the owner."}</span>}
          </div>
        </aside>

        <div className="profile-main">
          <div className="tiles">
            <div className="tile"><b>{a.counts.articles}</b><span>Articles</span></div>
            <div className="tile"><b>{a.counts.answers}</b><span>Answers</span></div>
            {isOwner ? <div className="tile"><b>{a.counts.topics}</b><span>Topics completed</span></div> : <div className="tile"><b>{a.counts.solved}</b><span>Solutions</span></div>}
            <div className="tile"><b>{a.counts.teams}</b><span>Teams</span></div>
          </div>

          <section className="profile-section" aria-labelledby="act-h">
            <h2 id="act-h">{a.total} {a.total === 1 ? "contribution" : "contributions"} in the last year</h2>
            <div className="heatmap-scroll">
              <div className="heatmap" role="img" aria-label={`${a.total} contributions in the last year: articles, discussion posts${isOwner ? ", completed topics" : ""} and accepted solutions.`}>
                <div className="heatmap-months" aria-hidden="true">{months.map((mo) => <span key={`${mo.col}-${mo.label}`} style={{ gridColumn: mo.col + 1 }}>{mo.label}</span>)}</div>
                <div className="heatmap-cells" aria-hidden="true">
                  {cells.map((c) => <i key={c.date} data-l={c.level} title={`${c.n || "No"} ${c.n === 1 ? "contribution" : "contributions"} on ${c.date}`} />)}
                </div>
              </div>
            </div>
            <p className="heatmap-legend small muted" aria-hidden="true">Less {[0, 1, 2, 3, 4].map((l) => <i key={l} data-l={l} />)} More</p>
          </section>

          <section className="profile-section" aria-labelledby="art-h">
            <h2 id="art-h">Articles</h2>
            {m.posts.length === 0 ? <p className="muted small">No published articles yet.</p> : (
              <ul className="list-rows">
                {m.posts.map((post) => (
                  <li key={post.slug} className="list-row">
                    <Link href={`/insights/${post.slug}`} className="link">{post.title}</Link>
                    <span className="small muted">{post.category ? `${post.category.name} · ` : ""}{fmtDate(post.publishedAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {(p.skills.length > 0 || p.interests.length > 0) && (
            <section className="profile-section profile-tags" aria-label="Skills and interests">
              {p.skills.length > 0 && <div><h2>Skills</h2><div className="chips">{p.skills.map((s) => <Link key={s} className="chip" href={`/members?skill=${encodeURIComponent(s)}`}>{s}</Link>)}</div></div>}
              {p.interests.length > 0 && <div><h2>Interests</h2><div className="chips">{p.interests.map((s) => {
                const known = PROFILE_INTERESTS.includes(s as (typeof PROFILE_INTERESTS)[number]);
                return <Link key={s} className="chip on" href={known ? `/members?scope=all&interest=${encodeURIComponent(s)}` : `/members?scope=all&skill=${encodeURIComponent(s)}`}>{s}</Link>;
              })}</div></div>}
            </section>
          )}

          <section className="profile-section" aria-labelledby="team-h">
            <h2 id="team-h">Teams &amp; projects</h2>
            {m.teams.length === 0 ? <p className="muted small">Not part of any team yet.</p> : (
              <ul className="list-rows">{m.teams.map((t) => <li key={t.slug} className="list-row"><Link href={`/teams/${t.slug}`} className="link">{t.name}</Link><span className="small muted">{t.role} · {t.status}</span></li>)}</ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
