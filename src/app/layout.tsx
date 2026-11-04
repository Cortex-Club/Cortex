import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import "@fontsource/orbitron/500.css";
import "@fontsource/orbitron/600.css";
import "@fontsource/orbitron/700.css";
import "@fontsource/orbitron/800.css";
import "@fontsource/montserrat/800.css";
import "@fontsource-variable/inter";
import "./globals.css";
import { Analytics } from "@vercel/analytics/next";
import { SiteHeader } from "@/components/site/header";
import { SiteFooter } from "@/components/site/footer";
import { Intro } from "@/components/site/intro";
import { ScrollReveal } from "@/components/site/scroll-reveal";
import { ScrollParallax } from "@/components/site/scroll-parallax";
import { CopyGuard } from "@/components/site/copy-guard";
import { CookieConsent } from "@/components/site/cookie-consent";
import { SiteEffects } from "@/components/site/site-effects";
import { getAnnouncements } from "@/server/site";
import { appUrl } from "@/lib/utils";

export const metadata: Metadata = {
  metadataBase: new URL(appUrl()),
  title: { default: "CORTEX — AI-Focused Society", template: "%s · CORTEX" },
  description: "A college-wide community at Dronacharya College of Engineering for students interested in artificial intelligence, software, data and technology.",
  openGraph: { title: "CORTEX — Beyond the obvious.", description: "A college-wide community for students curious about AI, software, data and technology.", type: "website", siteName: "CORTEX", locale: "en_IN" },
  twitter: { card: "summary_large_image", title: "CORTEX — Beyond the obvious.", description: "A college-wide community for students curious about AI, software, data and technology." },
  verification: process.env.GOOGLE_SITE_VERIFICATION ? { google: process.env.GOOGLE_SITE_VERIFICATION } : undefined,
};
export const viewport: Viewport = { themeColor: "#f5f5f5" };

// Runs before first paint: resolves the theme and plays the logo intro on every full page load.
const bootstrap = () => `(function(){try{var d=document.documentElement,t=null;try{t=localStorage.getItem('cortex-theme')}catch(e){}
if(t!=='light'&&t!=='dark'){t='light'}d.setAttribute('data-theme',t);var m=document.querySelector('meta[name="theme-color"]');if(m)m.content=t==='dark'?'#090909':'#f5f5f5';
var rm=matchMedia('(prefers-reduced-motion: reduce)').matches,skip=/^\\/(admin|verify-email|reset-password)/.test(location.pathname);
if(!rm&&!skip){d.setAttribute('data-intro','1')}}catch(e){}})();`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [latest] = await getAnnouncements(1).catch(() => []);
  const nonce = (await headers()).get("x-nonce") ?? undefined; // set by src/proxy.ts in production
  return (
    <html lang="en" data-theme="light" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: bootstrap() }} />
      </head>
      <body>
        <Intro />
        <SiteEffects />
        <CopyGuard />
        <a className="skip-link" href="#main">Skip to content</a>
        {latest && latest.pinned && (
          <div className="announce" role="note">
            <div className="container"><b>NOTICE</b> <span>{latest.title}</span></div>
          </div>
        )}
        <SiteHeader />
        <ScrollReveal />
        <ScrollParallax />
        <main id="main">{children}</main>
        <SiteFooter />
        <CookieConsent analyticsId={process.env.GOOGLE_ANALYTICS_ID ?? ""} nonce={nonce} />
        <Analytics />
      </body>
    </html>
  );
}

