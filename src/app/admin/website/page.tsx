import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { getDivisions, getSetting } from "@/server/site";
import { AutoForm } from "@/components/ui/auto-form";

export const metadata: Metadata = { title: "Homepage & divisions" };

export default async function Website() {
  const v = await getViewer();
  if (!v?.perms.has("site.manage")) notFound();
  const [divisions, hero, about, join, contact] = await Promise.all([getDivisions(), getSetting("hero"), getSetting("about"), getSetting("join"), getSetting("contact")]);
  return (
    <div className="stack">
      <h1 style={{ fontSize: "1.6rem" }}>Homepage &amp; divisions</h1>
      <section className="card stack" aria-labelledby="dv">
        <h2 id="dv" style={{ fontSize: "0.85rem", letterSpacing: "0.2em" }}>Divisions (exactly three)</h2>
        <p className="small muted">The society has three divisions. Their names and descriptions below are placeholders until the official ones are supplied. Divisions cannot be added or removed.</p>
        {divisions.map((d, i) => (
          <details key={d.id} className="panel" open={i === 0}>
            <summary>{i + 1}. {d.name}</summary>
            <div className="inner">
              <AutoForm url={`/api/admin/divisions/${d.id}`} method="PATCH" submitLabel="Save division" initial={{ name: d.name, tagline: d.tagline ?? "", description: d.description ?? "" }}
                fields={[{ name: "name", label: "Name", required: true }, { name: "tagline", label: "Tagline" }, { name: "description", label: "Description", type: "textarea", rows: 4 }]} />
            </div>
          </details>
        ))}
      </section>
      <section className="card" aria-labelledby="hr">
        <h2 id="hr" style={{ fontSize: "0.85rem", letterSpacing: "0.2em" }}>Hero</h2>
        <AutoForm url="/api/admin/site/hero" method="PUT" submitLabel="Save hero" initial={hero}
          fields={[{ name: "intro", label: "Introduction", type: "textarea", rows: 3 }, { name: "tags", label: "HUD tags (shown beside the visual)", type: "list" }]} />
      </section>
      <section className="card" aria-labelledby="ab">
        <h2 id="ab" style={{ fontSize: "0.85rem", letterSpacing: "0.2em" }}>About CORTEX</h2>
        <p className="small muted">Keep placeholder text until the society approves official wording.</p>
        <AutoForm url="/api/admin/site/about" method="PUT" submitLabel="Save about" initial={about}
          fields={[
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
