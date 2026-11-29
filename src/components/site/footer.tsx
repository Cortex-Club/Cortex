import Link from "next/link";
import { cachedSetting } from "@/server/public-data";
import { CookieSettingsButton } from "@/components/site/cookie-consent";
import { MazeC } from "@/components/brand/logo";
import { FooterMark } from "./footer-mark";

const COLUMNS = [
  { title: "Society", links: [["About", "/#about"], ["Divisions", "/#divisions"], ["Team", "/team"], ["Events", "/events"], ["Memories", "/memories"], ["Join", "/join"]] },
  { title: "Platform", links: [["Insights", "/insights"], ["Research Radar", "/research"], ["Learning Hub", "/learn"], ["Problem Lab", "/problems"], ["Teams", "/teams"], ["Members", "/members"]] },
] as const;

export async function SiteFooter() {
  const c = await cachedSetting("contact");
  return (
    <footer className="site-footer" id="contact" data-scene="quiet">
      <div className="container">
        <div className="footer-top">
          <div className="footer-lede">
            <MazeC className="footer-c" />
            <p>A college-wide community for AI, software, data and technology at Dronacharya College of Engineering.</p>
          </div>
          {COLUMNS.map((col) => (
            <nav key={col.title} aria-label={col.title}>
              <h2 className="footer-heading">{col.title}</h2>
              <ul>{col.links.map(([label, href]) => <li key={href}><Link href={href}>{label}</Link></li>)}</ul>
            </nav>
          ))}
          <div>
            <h2 className="footer-heading">Contact</h2>
            <ul>
              {c.email && <li><a href={`mailto:${c.email}`}>{c.email}</a></li>}
              {c.github && <li><a href={c.github} rel="noopener noreferrer" target="_blank">GitHub</a></li>}
              {c.x && <li><a href={c.x} rel="noopener noreferrer" target="_blank">X</a></li>}
              <li className="muted">{c.location}</li>
            </ul>
          </div>
        </div>
        <FooterMark />
        <div className="footer-base">
          <span>© {new Date().getFullYear()} CORTEX. All rights reserved.</span>
          <span className="footer-legal"><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><Link href="/brand">Brand</Link><CookieSettingsButton /></span>
        </div>
      </div>
    </footer>
  );
}
