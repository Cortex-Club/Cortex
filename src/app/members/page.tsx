import type { Metadata } from "next";
import Link from "next/link";
import { getViewer } from "@/lib/auth";
import { ACADEMIC_YEARS, BRANCHES, PROFILE_INTERESTS } from "@/lib/constants";
import { getDivisions } from "@/server/site";
import { listMembers } from "@/server/profiles";
import { Avatar, Empty, FilterForm, PageHead, Pagination } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Member directory", description: "Meet CORTEX community members working across AI, machine learning and related fields." };
export const dynamic = "force-dynamic";

type SP = { q?: string; division?: string; branch?: string; year?: string; skill?: string; interest?: string; scope?: string; page?: string };

export default async function MembersPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const viewer = await getViewer();
  const [res, divisions] = await Promise.all([
    listMembers(viewer, { q: sp.q, division: sp.division, branch: sp.branch, year: sp.year, skill: sp.skill, interest: PROFILE_INTERESTS.includes(sp.interest as (typeof PROFILE_INTERESTS)[number]) ? sp.interest : undefined, scope: sp.scope === "all" ? "all" : "members", page: Number(sp.page) || 1 }),
    getDivisions(),
  ]);
  return (
    <>
      <PageHead eyebrow="People" title="Community directory">Public profiles of CORTEX Community members. Contact details appear only to approved Community members, and only when the profile owner chooses to share them.</PageHead>
      <div className="container" style={{ paddingBottom: 80 }}>
        <FilterForm action="/members">
          <div className="field grow"><label htmlFor="q">Name</label><input id="q" className="input" name="q" defaultValue={sp.q} placeholder="Search by name" /></div>
          <div className="field"><label htmlFor="division">Division</label><select id="division" name="division" className="input" defaultValue={sp.division ?? ""}><option value="">All</option>{divisions.map((d) => <option key={d.id} value={d.slug}>{d.name}</option>)}</select></div>
          <div className="field"><label htmlFor="branch">Branch</label><select id="branch" name="branch" className="input" defaultValue={sp.branch ?? ""}><option value="">All</option>{BRANCHES.map((b) => <option key={b}>{b}</option>)}</select></div>
          <div className="field"><label htmlFor="year">Year</label><select id="year" name="year" className="input" defaultValue={sp.year ?? ""}><option value="">All</option>{ACADEMIC_YEARS.map((b) => <option key={b}>{b}</option>)}</select></div>
          <div className="field"><label htmlFor="skill">Skill / interest</label><input id="skill" className="input" name="skill" defaultValue={sp.skill} placeholder="e.g. PyTorch" /></div>
          <div className="field"><label htmlFor="interest">Technical interest</label><select id="interest" name="interest" className="input" defaultValue={sp.interest ?? ""}><option value="">Any</option>{PROFILE_INTERESTS.map((interest) => <option key={interest} value={interest}>{interest}</option>)}</select></div>
          <div className="field"><label htmlFor="scope">Show</label><select id="scope" name="scope" className="input" defaultValue={sp.scope ?? "members"}><option value="members">Community members</option><option value="all">Everyone with a public profile</option></select></div>
        </FilterForm>
        <p className="muted small">{res.total} {res.total === 1 ? "profile" : "profiles"}</p>
        {res.items.length ? (
          <div className="grid c3">
            {res.items.map((m) => (
              <article key={m.slug} className="card hover">
                <div className="person">
                  <Avatar name={m.name} src={m.avatarUrl} size="md" />
                  <div>
                    <h3><Link href={`/members/${m.slug}`}>{m.name}</Link></h3>
                    <div className="role">{[m.branch, m.academicYear].filter(Boolean).join(" · ") || "—"}</div>
                  </div>
                </div>
                <div className="chips" style={{ margin: "14px 0 8px" }}>
                  {m.isMember ? <span className="chip solid">Member</span> : <span className="chip">Registered</span>}
                  {m.isLead && <span className="chip on">Division lead</span>}
                  {m.division && <span className="chip">{m.division.name}</span>}
                </div>
                {m.skills.length > 0 && <div className="chips"><span className="small muted">Skills</span>{m.skills.slice(0, 4).map((s) => <span key={s} className="chip">{s}</span>)}</div>}
                {m.interests.length > 0 && <div className="chips profile-interest-tags"><span className="small muted">Interests</span>{m.interests.map((interest) => {
                  const known = PROFILE_INTERESTS.includes(interest as (typeof PROFILE_INTERESTS)[number]);
                  return <Link key={interest} className="chip on" href={known ? `/members?scope=all&interest=${encodeURIComponent(interest)}` : `/members?scope=all&skill=${encodeURIComponent(interest)}`}>{interest}</Link>;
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
