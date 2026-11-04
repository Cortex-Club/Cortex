import Link from "next/link";
import { getSetting } from "@/server/site";
import { Wordmark } from "../brand/logo";
import { CookieSettingsButton } from "./cookie-consent";

export async function SiteFooter() {
  const c = await getSetting("contact");
  return (
    <footer className="site-footer" id="contact">
      <div className="container">
        <div className="footer-grid">
          <div>
            <Wordmark />
            <p className="muted small" style={{ maxWidth: "34ch" }}>CORTEX — a college-wide community for AI, software, data and technology at Dronacharya College of Engineering.</p>
            <p style={{ fontFamily: "var(--font-display)", letterSpacing: "0.2em", textTransform: "uppercase", color: "var(--accent)", fontSize: "0.7rem" }}>Beyond the obvious.</p>
          </div>
          <div>
            <h4>Explore</h4>
            <ul>
              <li><Link href="/#about">About</Link></li>
              <li><Link href="/#divisions">Divisions</Link></li>
              <li><Link href="/#team">Team</Link></li>
              <li><Link href="/members">Member directory</Link></li>
            </ul>
          </div>
          <div>
            <h4>Community</h4>
            <ul>
              <li><Link href="/insights">Insights</Link></li>
              <li><Link href="/research">Research Radar</Link></li>
              <li><Link href="/learn">Learning Hub</Link></li>
              <li><Link href="/problems">Problem Lab</Link></li>
              <li><Link href="/teams">Teams</Link></li>
            </ul>
          </div>
          <div>
            <h4>Connect</h4>
            <ul>
              {c.email && <li><a href={`mailto:${c.email}`}>{c.email}</a></li>}
              {c.github && <li><a href={c.github} rel="noopener noreferrer" target="_blank">GitHub</a></li>}
              {c.x && <li><a href={c.x} rel="noopener noreferrer" target="_blank">X</a></li>}
              <li className="muted">{c.location}</li>
              <li><Link href="/join">Join CORTEX</Link></li>
            </ul>
          </div>
        </div>
        <div className="footer-base">
          <span>© {new Date().getFullYear()} CORTEX — College-wide AI &amp; technology community. All rights reserved.</span>
          <span className="footer-legal"><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><CookieSettingsButton /></span>
          <span>Dronacharya College of Engineering · Gurugram University</span>
        </div>
      </div>
    </footer>
  );
}
