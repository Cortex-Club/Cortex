import Link from "next/link";
import { EnvelopeSimple } from "@phosphor-icons/react/ssr";
import { cachedSetting } from "@/server/public-data";
import { CookieSettingsButton } from "@/components/site/cookie-consent";
import { MazeC } from "@/components/brand/logo";
import { FooterMark } from "./footer-mark";

const COLUMNS = [
  { title: "Society", links: [["About", "/#about"], ["Divisions", "/#divisions"], ["Team", "/team"], ["Events", "/events"], ["Memories", "/memories"], ["Join", "/join"]] },
  { title: "Platform", links: [["Articles", "/insights"], ["Research Radar", "/research"], ["Learning Hub", "/learn"], ["Teams", "/teams"], ["Members", "/members"]] },
] as const;

export async function SiteFooter() {
  const c = await cachedSetting("contact");
  const email = c.email || "thecortex.aiml26@gmail.com";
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
              <li><a className="footer-contact-link" href={`mailto:${email}`}><EnvelopeSimple size={17} aria-hidden="true" />{email}</a></li>
              {([["Instagram", c.instagram], ["LinkedIn", c.linkedin], ["GitHub", c.github], ["X", c.x]] as const).map(([label, href]) =>
                href ? <li key={label}><a href={href} rel="noopener noreferrer me" target="_blank">{label}</a></li> : null)}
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
