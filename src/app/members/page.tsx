import type { Metadata } from "next";
import Link from "next/link";
import { getViewer } from "@/lib/auth";
import { PROFILE_INTERESTS } from "@/lib/constants";
import { listMembers } from "@/server/profiles";
import { Avatar, Empty, FilterForm, Pagination } from "@/components/ui/misc";
import { PageHead } from "@/components/ui/page-head";
import { VerifiedTick } from "@/components/ui/role-badge";
import { RoleBadge } from "@/components/ui/role-badge";

export const metadata: Metadata = { title: "Member directory", description: "Meet CORTEX community members working across AI, machine learning and related fields." };
export const dynamic = "force-dynamic";

type SP = { q?: string; division?: string; branch?: string; year?: string; skill?: string; interest?: string; scope?: string; page?: string };

export default async function MembersPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const viewer = await getViewer();
  const res = await listMembers(viewer, {
    q: sp.q,
    division: sp.division,
    branch: sp.branch,
    year: sp.year,
    skill: sp.skill,
    interest: PROFILE_INTERESTS.includes(sp.interest as (typeof PROFILE_INTERESTS)[number]) ? sp.interest : undefined,
    scope: sp.scope === "all" ? "all" : "members",
    page: Number(sp.page) || 1,
  });
  return (
    <>
      <PageHead kind="members" eyebrow="People" title="Community directory">Public profiles of CORTEX Community members. Contact details appear only to approved Community members, and only when the profile owner chooses to share them.</PageHead>
      <div className="container" style={{ paddingBottom: 80 }}>
        <FilterForm action="/members" active={!!(sp.q || sp.skill || sp.scope === "all" || sp.division || sp.branch || sp.year || sp.interest)}>
          <div className="field grow"><label htmlFor="q">Name</label><input id="q" className="input" name="q" defaultValue={sp.q} placeholder="Search by name" /></div>
          <div className="field"><label htmlFor="skill">Skills or interests</label><input id="skill" className="input" name="skill" defaultValue={sp.skill} placeholder="e.g. AI, DSA, PyTorch" /></div>
          <div className="field"><label htmlFor="scope">Show</label><select id="scope" name="scope" className="input" defaultValue={sp.scope ?? "members"}><option value="members">Community members</option><option value="all">Everyone with a public profile</option></select></div>
        </FilterForm>
        <h2 className="sr-only">Members</h2>
        {res.items.length ? (
          <div className="grid c3">
            {res.items.map((m) => (
              <article key={m.slug} className={`mem-card${m.titles[0] ? " is-lead" : ""}`}>
                <div className="mem-top">
                  <Avatar name={m.name} src={m.avatarUrl} size="lg" />
                  <span className={`mem-status${m.isMember ? " on" : ""}`}>{m.isMember ? "Member" : "Registered"}</span>
                </div>
                <h3 className="mem-name"><Link href={`/members/${m.slug}`} className="mem-link">{m.name}</Link>{m.isMember && <VerifiedTick size={16} />}</h3>
                <p className="mem-meta">{[m.branch, m.academicYear, m.division?.name].filter(Boolean).join(" · ") || "CORTEX"}</p>
                {m.titles[0] && <p className="mem-title"><RoleBadge tier="lead" size="sm">{m.titles[0]}</RoleBadge></p>}
                {m.bio && <p className="mem-bio">{m.bio}</p>}
                {m.skills.length > 0 && <p className="mem-skills">{m.skills.slice(0, 4).join(" / ")}</p>}
                {m.interests.length > 0 && <div className="chips mem-interests">{m.interests.slice(0, 3).map((interest) => {
                  const known = PROFILE_INTERESTS.includes(interest as (typeof PROFILE_INTERESTS)[number]);
                  return <Link key={interest} className="chip" href={known ? `/members?scope=all&interest=${encodeURIComponent(interest)}` : `/members?scope=all&skill=${encodeURIComponent(interest)}`}>{interest}</Link>;
                })}</div>}
              </article>
            ))}
          </div>
        ) : <Empty>No profiles match.</Empty>}
        <Pagination page={res.page} pages={res.pages} base="/members" params={{ q: sp.q, division: sp.division, branch: sp.branch, year: sp.year, skill: sp.skill, interest: sp.interest, scope: sp.scope }} />
      </div>
    </>
  );
}
