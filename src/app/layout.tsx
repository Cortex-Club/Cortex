import { SiteFooter } from "@/components/site/footer";
import { FooterGate } from "@/components/site/footer-gate";
import type { Metadata, Viewport } from "next";
import { cookies, headers } from "next/headers";
import { Bricolage_Grotesque, Geist, JetBrains_Mono } from "next/font/google";
import { SiteAnalytics } from "@/components/site/analytics";
import { CookieConsent } from "@/components/site/cookie-consent";
import { cachedAnnouncements } from "@/server/public-data";
import { NOTICE_COOKIE, appUrl } from "@/lib/utils";
import { NoticeBar } from "@/components/site/notice-bar";
import { SiteHeader } from "@/components/site/header";
import { HoverScale } from "@/components/site/hover-scale";
import { Loader } from "@/components/site/loader";
import { SmoothScroll } from "@/components/motion/smooth-scroll";
import { SceneMount } from "@/components/scene/scene-mount";
import { CopyGuard } from "@/components/site/copy-guard";
import { JsonLd, ORG, OTHER_NAMES, abs } from "@/components/seo/json-ld";
import "./globals.css";
import "./site.css";
import "./home.css";
import "./pages.css";

const display = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-bricolage", display: "swap" });
const sans = Geist({ subsets: ["latin"], variable: "--font-geist", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(appUrl()),
  title: { default: "CORTEX · Cortex Club DCE, AI Society at Dronacharya College", template: "%s · CORTEX DCE" },
  description: "CORTEX (The Cortex, Cortex Club) is the student AI society at Dronacharya College of Engineering (DCE), Gurugram, for AI, software, data and technology.",
  // No title/description here: they would override every page's own, so each page's <title> and description are used.
  openGraph: { type: "website", siteName: "CORTEX", locale: "en_IN" },
  // No twitter-image file: X falls back to the og:image; this makes it the large card.
  twitter: { card: "summary_large_image" },
  // "./" resolves to each page's own path without the query string, so filtered or tracked URLs
  // (?page=2, ?utm_source=…) are not indexed as duplicates.
  alternates: { canonical: "./" },
  // Search Console / Bing Webmaster ownership tags. Set the tokens in Vercel; unset means no tag is rendered.
  verification: { google: process.env.GOOGLE_SITE_VERIFICATION || undefined, other: process.env.BING_SITE_VERIFICATION ? { "msvalidate.01": process.env.BING_SITE_VERIFICATION } : undefined },
};
export const viewport: Viewport = { themeColor: "#09090a" };

// Runs before first paint, on every full page load (not on in-site navigation): theme (dark by default) and whether the
// opening sequence plays: only on the first page of a visit (refreshing or opening a second link never waits behind it again).
const bootstrap = `(function(){try{var d=document.documentElement,t=null;try{t=localStorage.getItem('cortex-theme')}catch(e){}
if(t!=='light'&&t!=='dark'){t='dark'}d.setAttribute('data-theme',t);var m=document.querySelector('meta[name="theme-color"]');if(m)m.content=t==='dark'?'#09090a':'#eeede9';
var rm=matchMedia('(prefers-reduced-motion: reduce)').matches,skip=/^\\/(admin|dashboard|welcome|lead|verify-email|reset-password)/.test(location.pathname);
var seen=false;try{seen=sessionStorage.getItem('cortex-v2-loader')==='1'}catch(e){}
if(!rm&&!skip&&!seen){d.setAttribute('data-loader','1')}}catch(e){}})();`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [latest] = await cachedAnnouncements(1).catch(() => []);
  const nonce = (await headers()).get("x-nonce") ?? undefined; // set by proxy.ts in production
  const closed = (await cookies()).get(NOTICE_COOKIE)?.value;
  return (
    <html lang="en" data-theme="dark" className={`${display.variable} ${sans.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: bootstrap }} />
      </head>
      <body>
        <CopyGuard />
        <Loader />
        <SceneMount />
        <SmoothScroll />
        <HoverScale />
        <a className="skip-link" href="#main">Skip to content</a>
        {latest?.pinned && latest.id !== closed && <NoticeBar key={latest.id} id={latest.id} title={latest.title} body={latest.body} />}
        <SiteHeader />
        <main id="main">{children}</main>
        <FooterGate><SiteFooter /></FooterGate>
        <JsonLd data={{ "@graph": [ORG, { "@type": "WebSite", "@id": abs("/#site"), name: "CORTEX", alternateName: OTHER_NAMES, url: abs("/"), publisher: { "@id": ORG["@id"] }, inLanguage: "en-IN" }] }} />
        <CookieConsent analyticsId={process.env.GOOGLE_ANALYTICS_ID ?? ""} nonce={nonce} />
        <SiteAnalytics />
      </body>
    </html>
  );
}
