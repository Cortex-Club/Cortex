import { appUrl } from "@/lib/utils";

// Structured data for search engines and AI answer engines (schema.org). Not executed by the browser, so the CSP
// does not apply; `<` is escaped so a title like "</script>" cannot close the tag (per the Next.js JSON-LD guide).
export function JsonLd({ data }: { data: object }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(data) }} />;
}

export const jsonLdString = (data: object) => JSON.stringify({ "@context": "https://schema.org", ...data }).replace(/</g, "\\u003c");

export const abs = (path: string) => new URL(path, appUrl()).href;

// The society's identity, once: the schema below, llms.txt and the Join FAQ read it.
// "CORTEX" alone is shared by many organisations; these tie the name to this society for search and AI answers.
export const OTHER_NAMES = ["CORTEX DCE", "The AI Society of DCE", "Cortex AI Club", "The Cortex", "Cortex Club", "Cortex Club DCE", "DCE Cortex", "CORTEX AI Society"];
// The same names run together, as people type them in a search box or a handle. Schema only.
const TYPED_NAMES = ["CortexDCE", "DCECortex", "CortexClub", "CortexClubDCE", "TheCortex", "Cortex Dronacharya"];
export const PROFILES = [
  { label: "Instagram", url: "https://www.instagram.com/thecortex.dce/" },
  { label: "LinkedIn", url: "https://www.linkedin.com/company/the-cortexdce/" },
  { label: "GitHub", url: "https://github.com/Cortex-Club" },
];

export const ORG = {
  "@type": "Organization",
  "@id": abs("/#org"),
  name: "CORTEX",
  alternateName: [...OTHER_NAMES, ...TYPED_NAMES, "CORTEX AI-Focused Society", "CORTEX, Dronacharya College of Engineering"],
  disambiguatingDescription: "The student AI society of Dronacharya College of Engineering (DCE), Gurugram, India. Not related to other companies or products named Cortex.",
  slogan: "Beyond the obvious.",
  url: abs("/"),
  logo: abs("/icon.png"), // Google wants a raster logo for Organization
  sameAs: PROFILES.map((p) => p.url),
  mainEntityOfPage: abs("/"),
  knowsAbout: ["Artificial intelligence", "Machine learning", "Software engineering", "Data science"],
  description: "A college-wide community at Dronacharya College of Engineering, Gurugram, for students interested in artificial intelligence, software, data and technology.",
  parentOrganization: { "@type": "CollegeOrUniversity", name: "Dronacharya College of Engineering", alternateName: "DCE", url: "https://ggnindia.dronacharya.info/", address: { "@type": "PostalAddress", addressLocality: "Gurugram", addressRegion: "Haryana", addressCountry: "IN" } },
};
