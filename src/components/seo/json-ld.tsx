import { appUrl } from "@/lib/utils";

// Structured data for search engines and AI answer engines (schema.org). Not executed by the browser, so the CSP
// does not apply; `<` is escaped so a title like "</script>" cannot close the tag (per the Next.js JSON-LD guide).
export function JsonLd({ data }: { data: object }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(data) }} />;
}

export const jsonLdString = (data: object) => JSON.stringify({ "@context": "https://schema.org", ...data }).replace(/</g, "\\u003c");

export const abs = (path: string) => new URL(path, appUrl()).href;

export const ORG = {
  "@type": "Organization",
  "@id": abs("/#org"),
  name: "CORTEX",
  // "CORTEX" alone is shared by many organisations; these tie the name to this society for search and AI answers.
  alternateName: ["CORTEX DCE", "CORTEX AI-Focused Society", "CORTEX, Dronacharya College of Engineering"],
  url: abs("/"),
  logo: abs("/icon.png"), // Google wants a raster logo for Organization
  sameAs: ["https://www.instagram.com/thecortex.dce/", "https://www.linkedin.com/company/the-cortexdce/"],
  description: "A college-wide community at Dronacharya College of Engineering, Gurugram, for students interested in artificial intelligence, software, data and technology.",
  parentOrganization: { "@type": "CollegeOrUniversity", name: "Dronacharya College of Engineering", address: { "@type": "PostalAddress", addressLocality: "Gurugram", addressRegion: "Haryana", addressCountry: "IN" } },
};
