import Link from "next/link";
import { cachedSetting } from "@/server/public-data";
import { CookieSettingsButton } from "@/components/site/cookie-consent";

const COLUMNS = [
  { title: "Society", links: [["About", "/#about"], ["Divisions", "/#divisions"], ["Team Cortex", "/team"], ["Events", "/events"], ["Memories", "/memories"], ["Join", "/join"]] },
  { title: "Platform", links: [["Articles", "/articles"], ["Research Radar", "/research"], ["Learning Hub", "/learn"], ["Teams", "/teams"]] },
] as const;

export async function SiteFooter() {
  const c = await cachedSetting("contact");
  const email = c.email || "thecortex.aiml26@gmail.com";
  return (
    <footer className="site-footer" id="contact" data-scene="quiet">
      <div className="container">
        <div className="footer-top">
          {COLUMNS.map((col) => (
            <nav key={col.title} aria-label={col.title}>
              <h2 className="footer-heading">{col.title}</h2>
              <ul>{col.links.map(([label, href]) => <li key={href}><Link href={href}>{label}</Link></li>)}</ul>
            </nav>
          ))}
          <div>
            <h2 className="footer-heading">Contact</h2>
            <ul>
              <li><a href={`mailto:${email}`}>Mail</a></li>
              {([["Instagram", c.instagram], ["LinkedIn", c.linkedin], ["GitHub", c.github], ["X", c.x]] as const).map(([label, href]) =>
                href ? <li key={label}><a href={href} rel="noopener noreferrer me" target="_blank">{label}</a></li> : null)}
              <li className="muted">{c.location}</li>
            </ul>
          </div>
        </div>
        <div className="footer-base">
          <span>© {new Date().getFullYear()} CORTEX. All rights reserved.</span>
          <span className="footer-legal"><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><Link href="/brand">Brand</Link><CookieSettingsButton /></span>
        </div>
      </div>
    </footer>
  );
}
