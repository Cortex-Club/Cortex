import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { Bricolage_Grotesque, Geist, JetBrains_Mono, Orbitron } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { CookieConsent } from "@/components/site/cookie-consent";
import { getAnnouncements } from "@/server/site";
import { appUrl } from "@/lib/utils";
import { SiteHeader } from "@/components/site/header";
import { SiteFooter } from "@/components/site/footer";
import { Loader } from "@/components/site/loader";
import { SmoothScroll } from "@/components/motion/smooth-scroll";
import { SceneMount } from "@/components/scene/scene-mount";
import { JsonLd, ORG, abs } from "@/components/seo/json-ld";
import "./globals.css";
import "./site.css";
import "./home.css";
import "./pages.css";

const display = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-bricolage", display: "swap" });
const sans = Geist({ subsets: ["latin"], variable: "--font-geist", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains", display: "swap" });
const mark = Orbitron({ subsets: ["latin"], weight: ["600", "700", "800"], variable: "--font-orbitron", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(appUrl()),
  title: { default: "CORTEX · AI Society at Dronacharya College of Engineering", template: "%s · CORTEX" },
  description: "A college-wide community at Dronacharya College of Engineering for students interested in artificial intelligence, software, data and technology.",
  openGraph: { title: "CORTEX · Beyond the obvious.", description: "A college-wide community for students curious about AI, software, data and technology.", type: "website", siteName: "CORTEX", locale: "en_IN" },
  // "./" resolves to each page's own path without the query string, so filtered or tracked URLs
  // (?page=2, ?utm_source=…) are not indexed as duplicates.
  alternates: { canonical: "./" },
};
export const viewport: Viewport = { themeColor: "#09090a" };

// Runs before first paint: theme (dark by default) and whether the opening sequence plays this session.
const bootstrap = `(function(){try{var d=document.documentElement,t=null;try{t=localStorage.getItem('cortex-theme')}catch(e){}
if(t!=='light'&&t!=='dark'){t='dark'}d.setAttribute('data-theme',t);var m=document.querySelector('meta[name="theme-color"]');if(m)m.content=t==='dark'?'#09090a':'#eeede9';
var seen=null;try{seen=sessionStorage.getItem('cortex-v2-loader')}catch(e){}
var rm=matchMedia('(prefers-reduced-motion: reduce)').matches,skip=/^\\/(admin|verify-email|reset-password)/.test(location.pathname);
if(!rm&&!skip&&!seen){d.setAttribute('data-loader','1')}}catch(e){}})();`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [latest] = await getAnnouncements(1).catch(() => []);
  const nonce = (await headers()).get("x-nonce") ?? undefined; // set by proxy.ts in production
  return (
    <html lang="en" data-theme="dark" className={`${display.variable} ${sans.variable} ${mono.variable} ${mark.variable}`} suppressHydrationWarning>
      <head>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: bootstrap }} />
      </head>
      <body>
        <Loader />
        <SceneMount />
        <div className="grain" aria-hidden="true" />
        <SmoothScroll />
        <a className="skip-link" href="#main">Skip to content</a>
        {latest?.pinned && (
          <div className="announce" role="note"><b>Notice</b><span>{latest.title}</span></div>
        )}
        <SiteHeader />
        <main id="main">{children}</main>
        <SiteFooter />
        <JsonLd data={{ "@graph": [ORG, { "@type": "WebSite", "@id": abs("/#site"), name: "CORTEX", url: abs("/"), publisher: { "@id": ORG["@id"] }, inLanguage: "en-IN" }] }} />
        <CookieConsent analyticsId={process.env.GOOGLE_ANALYTICS_ID ?? ""} nonce={nonce} />
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
