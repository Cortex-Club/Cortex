import type { Metadata } from "next";
import Link from "next/link";
import { cachedDivisions, cachedSetting } from "@/server/public-data";
import { PageHead } from "@/components/ui/page-head";
import { About } from "@/components/home/about";
import { Divisions } from "@/components/home/divisions";
import { JsonLd, ORG, abs } from "@/components/seo/json-ld";

export const metadata: Metadata = {
  title: "About CORTEX",
  description: "CORTEX is the AI society of Dronacharya College of Engineering, Gurugram: our mission, divisions and how to reach us. Students from every branch are welcome.",
};

// A page of its own (not only /#about) so search engines have one stable URL for "About" and "Contact".
export default async function AboutPage() {
  const [about, divisionSection, divisions, contact] = await Promise.all([
    cachedSetting("about"), cachedSetting("divisionSection"), cachedDivisions(), cachedSetting("contact"),
  ]);
  const email = contact.email || "thecortex.aiml26@gmail.com";
  const links = ([["Instagram", contact.instagram], ["LinkedIn", contact.linkedin], ["GitHub", contact.github], ["X", contact.x]] as const).filter(([, href]) => href);
  return (
    <>
      <JsonLd data={{ "@type": "AboutPage", "@id": abs("/about#page"), url: abs("/about"), name: "About CORTEX", about: { "@id": ORG["@id"] }, mainEntity: { "@id": ORG["@id"] }, inLanguage: "en-IN" }} />
      <PageHead eyebrow="The AI Society of DCE" title="About CORTEX">
        The student AI and technology society of Dronacharya College of Engineering, Gurugram. Students from every branch are welcome.
      </PageHead>
      <About about={{ ...about, heading: "Who we are" }} />
      <Divisions title={divisionSection.title} blurb={divisionSection.blurb} divisions={divisions} />
      <section className="container" id="get-in-touch" aria-labelledby="contact-h" style={{ paddingBlock: "48px 96px" }}>
        <h2 id="contact-h" className="label-head">Contact</h2>
        <p style={{ fontSize: "1.25rem", maxWidth: 640 }}>
          Email <a className="link" href={`mailto:${email}`}>{email}</a>{links.length > 0 && <>, or find us on {links.map(([label, href], i) => <span key={label}>{i > 0 && (i === links.length - 1 ? " and " : ", ")}<a className="link" href={href} rel="noopener noreferrer me" target="_blank">{label}</a></span>)}</>}.
        </p>
        <p className="muted">{contact.location && `${contact.location}. `}Want to take part? <Link className="link" href="/join">See how to join</Link>.</p>
      </section>
    </>
  );
}
