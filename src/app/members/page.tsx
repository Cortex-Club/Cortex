import type { Metadata } from "next";
import Link from "next/link";
import { getViewer } from "@/lib/auth";
import { listMembers } from "@/server/profiles";
import { Avatar, Empty, Pagination } from "@/components/ui/misc";
import { PageHead } from "@/components/ui/page-head";
import { VerifiedTick } from "@/components/ui/role-badge";
import { RoleBadge } from "@/components/ui/role-badge";

export const metadata: Metadata = { title: "Member directory", description: "Meet CORTEX community members working across AI, machine learning and related fields." };
export const dynamic = "force-dynamic";

type SP = { page?: string };

export default async function MembersPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const viewer = await getViewer();
  const res = await listMembers(viewer, { page: Number(sp.page) || 1 });
  return (
    <>
      <PageHead kind="members" eyebrow="People" title="Community directory">Public profiles of CORTEX Community members. Contact details appear only to approved Community members, and only when the profile owner chooses to share them.</PageHead>
      <div className="container" style={{ paddingBottom: 80 }}>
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
                {m.interests.length > 0 && <div className="chips mem-interests">{m.interests.slice(0, 3).map((interest) => <span key={interest} className="chip">{interest}</span>)}</div>}
              </article>
            ))}
          </div>
        ) : <Empty>No public member profiles yet.</Empty>}
        <Pagination page={res.page} pages={res.pages} base="/members" params={{}} />
      </div>
    </>
  );
}
