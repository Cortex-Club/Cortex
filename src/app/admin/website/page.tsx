import { db } from "@/lib/db";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { getDivisions, getSetting } from "@/server/site";
import { AutoForm } from "@/components/ui/auto-form";
import { Act } from "@/components/ui/act";

export const metadata: Metadata = { title: "Homepage & divisions" };

export default async function Website() {
  const v = await getViewer();
  if (!v?.perms.has("site.manage")) notFound();
  const [divisions, hero, about, join, contact, divisionSection, memories, approved] = await Promise.all([getDivisions(), getSetting("hero"), getSetting("about"), getSetting("join"), getSetting("contact"), getSetting("divisionSection"), getSetting("memories"), db.user.count({ where: { membershipStatus: "approved" } })]);
  return (
    <div className="stack">
      <h1 className="admin-title">Homepage &amp; divisions</h1>
      <section className="card stack" aria-labelledby="dv">
        <h2 id="dv" style={{ fontSize: "0.85rem", letterSpacing: "0.2em" }}>Divisions</h2>
        <p className="small muted">Add, rename, reorder and describe divisions here. A division can be removed only after its profiles, roles, roadmaps, positions and applications have been reassigned.</p>
        <details className="panel create"><summary>Create a division</summary><div className="inner"><AutoForm columns url="/api/admin/divisions" submitLabel="Create division" reset initial={{ sortOrder: divisions.length }} fields={[
          { name: "name", label: "Name", required: true },
          { name: "slug", label: "URL slug", help: "Optional. Leave blank to generate it from the name." },
          { name: "tagline", label: "Tagline" },
          { name: "description", label: "Description", type: "textarea", rows: 3 },
          { name: "sortOrder", label: "Display order", type: "number", help: "Lower numbers appear first." },
        ]} /></div></details>
        <details className="panel"><summary>Homepage division section</summary><div className="inner"><AutoForm url="/api/admin/site/divisionSection" method="PUT" submitLabel="Save section" initial={divisionSection} fields={[
          { name: "title", label: "Section heading", required: true },
          { name: "blurb", label: "Section description", type: "textarea", rows: 3 },
        ]} /></div></details>
        <details className="panel"><summary>Homepage &ldquo;Moments we kept&rdquo; section</summary><div className="inner"><AutoForm url="/api/admin/site/memories" method="PUT" submitLabel="Save section" initial={memories} fields={[
          { name: "show", label: "Show “Moments we kept” on the homepage", type: "checkbox", help: "Photos from past events (add them under Admin → Events → Memories). The section stays hidden while no past event has photos. The /memories page is always available." },
        ]} /></div></details>
        {divisions.map((d, i) => (
          <details key={d.id} className="panel" open={i === 0}>
            <summary>{i + 1}. {d.name} <span className="muted small">/{d.slug}</span></summary>
            <div className="inner stack">
              <AutoForm columns url={`/api/admin/divisions/${d.id}`} method="PATCH" submitLabel="Save division" initial={{ name: d.name, slug: d.slug, tagline: d.tagline ?? "", description: d.description ?? "", sortOrder: d.sortOrder }}
                fields={[
                  { name: "name", label: "Name", required: true },
                  { name: "slug", label: "URL slug", required: true, help: "Changing this also changes the public division link." },
                  { name: "tagline", label: "Tagline" },
                  { name: "description", label: "Description", type: "textarea", rows: 4 },
                  { name: "sortOrder", label: "Display order", type: "number", help: "Lower numbers appear first." },
                ]} />
              <Act url={`/api/admin/divisions/${d.id}`} method="DELETE" confirm={`Remove “${d.name}”? This works only when no profiles, roles, roadmaps, positions or applications use it.`} className="btn sm danger">Remove unused division</Act>
            </div>
          </details>
        ))}
      </section>
      <section className="card" aria-labelledby="hr">
        <h2 id="hr" style={{ fontSize: "0.85rem", letterSpacing: "0.2em" }}>Hero</h2>
        <AutoForm url="/api/admin/site/hero" method="PUT" submitLabel="Save hero" initial={hero}
          fields={[{ name: "kicker", label: "Eyebrow label", required: true }, { name: "title", label: "Main heading", required: true }, { name: "highlight", label: "Accent heading", required: true }, { name: "intro", label: "Introduction", type: "textarea", rows: 3 }, { name: "ctaLabel", label: "Main button label", required: true }, { name: "tags", label: "HUD tags (shown beside the visual)", type: "list" }, { name: "membersExtra", label: "Members: add to the automatic count", type: "number", help: `Automatic count right now: ${approved} approved members (goes up by itself with each approval). The site shows ${Math.max(0, approved + hero.membersExtra)} = automatic + this number. Use it for team members without an account, or a negative number to leave some out.` }]} />
      </section>
      <section className="card" aria-labelledby="ab">
        <h2 id="ab" style={{ fontSize: "0.85rem", letterSpacing: "0.2em" }}>About CORTEX</h2>
        <p className="small muted">Keep placeholder text until the society approves official wording.</p>
        <AutoForm url="/api/admin/site/about" method="PUT" submitLabel="Save about" initial={about}
          fields={[
            { name: "heading", label: "Section heading", required: true },
            { name: "purpose", label: "Purpose", type: "textarea", rows: 3 },
            { name: "mission", label: "Mission", type: "textarea", rows: 3 },
            { name: "vision", label: "Vision", type: "textarea", rows: 3 },
            { name: "philosophy", label: "Philosophy", type: "textarea", rows: 3 },
            { name: "activities", label: "Society activities (one per line)", type: "list", help: "Separate with commas or new lines." },
          ]} />
      </section>
      <section className="card" aria-labelledby="jn">
        <h2 id="jn" style={{ fontSize: "0.85rem", letterSpacing: "0.2em" }}>Join CORTEX content</h2>
        <AutoForm url="/api/admin/site/join" method="PUT" submitLabel="Save" initial={join}
          fields={[
            { name: "heading", label: "Section heading", required: true },
            { name: "intro", label: "Introduction", type: "textarea", rows: 3 },
            { name: "applicationsOpen", label: "Open membership applications now", type: "checkbox", help: "Enable after a session ends, when current third-year members move into fourth year, or to fill a vacant Community position. This shows Apply Now and opens the form; turn it off when the window closes. Selection includes auditions." },
            { name: "benefits", label: "Membership benefits", type: "list" },
            { name: "requirements", label: "Membership requirements", type: "list" },
            { name: "process", label: "Additional application process steps", type: "list", help: "These appear alongside the required timing and audition information. Keep them consistent with the selection process." },
          ]} />
      </section>
      <section className="card" aria-labelledby="ct">
        <h2 id="ct" style={{ fontSize: "0.85rem", letterSpacing: "0.2em" }}>Contact &amp; social links (footer)</h2>
        <AutoForm columns url="/api/admin/site/contact" method="PUT" submitLabel="Save contact" initial={contact}
          fields={[{ name: "email", label: "Contact email", type: "email" }, { name: "location", label: "Location" }, { name: "github", label: "GitHub URL", type: "url" }, { name: "x", label: "X URL", type: "url" }]} />
      </section>
    </div>
  );
}
