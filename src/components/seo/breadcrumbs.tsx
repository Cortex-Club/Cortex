import Link from "next/link";
import { JsonLd, abs } from "./json-ld";

/** "Home / Section" above a detail page, with the same trail as BreadcrumbList structured data. The current page is
 *  left out of both: its <h1> sits right below, and Google allows the trail to stop at the parent. */
export function Breadcrumbs({ trail }: { trail: [name: string, path: string][] }) {
  const items: [string, string][] = [["Home", "/"], ...trail];
  return (
    <>
      <nav aria-label="Breadcrumb" className="crumbs">
        <ol>{items.map(([name, path]) => <li key={path}><Link href={path}>{name}</Link></li>)}</ol>
      </nav>
      <JsonLd data={{ "@type": "BreadcrumbList", itemListElement: items.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: abs(path) })) }} />
    </>
  );
}
