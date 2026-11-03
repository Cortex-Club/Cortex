import type { Metadata, Viewport } from "next";
import "@fontsource/orbitron/500.css";
import "@fontsource/orbitron/600.css";
import "@fontsource/orbitron/700.css";
import "@fontsource/orbitron/800.css";
import "@fontsource/montserrat/800.css";
import "@fontsource-variable/inter";
import "./globals.css";
import { SiteHeader } from "@/components/site/header";
import { SiteFooter } from "@/components/site/footer";
import { Intro } from "@/components/site/intro";
import { ScrollReveal } from "@/components/site/scroll-reveal";
import { ScrollParallax } from "@/components/site/scroll-parallax";
import { CopyGuard } from "@/components/site/copy-guard";
import { CookieConsent } from "@/components/site/cookie-consent";
import { getAnnouncements } from "@/server/site";
import { SITE } from "@/lib/constants";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL ?? (process.env.NODE_ENV === "production" ? "https://cortex-club-website.vercel.app" : "http://localhost:3000")),
  title: { default: "CORTEX — AI-Focused Society", template: "%s · CORTEX" },
  description: "A student community exploring artificial intelligence, machine learning and the ideas shaping tomorrow. Dronacharya College of Engineering, Gurugram University.",
  openGraph: { title: "CORTEX — Beyond the obvious.", description: "An AI-focused society at Dronacharya College of Engineering.", type: "website", siteName: "CORTEX", locale: "en_IN" },
  twitter: { card: "summary_large_image", title: "CORTEX — Beyond the obvious.", description: "An AI-focused society at Dronacharya College of Engineering." },
  verification: process.env.GOOGLE_SITE_VERIFICATION ? { google: process.env.GOOGLE_SITE_VERIFICATION } : undefined,
};
export const viewport: Viewport = { themeColor: [{ media: "(prefers-color-scheme: light)", color: "#f5f5f5" }, { media: "(prefers-color-scheme: dark)", color: "#090909" }] };

// Runs before first paint: resolves the theme and plays the logo intro on every full page load.
const bootstrap = () => `(function(){try{var d=document.documentElement,t=null;try{t=localStorage.getItem('cortex-theme')}catch(e){}
if(t!=='light'&&t!=='dark'){t=matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'}d.setAttribute('data-theme',t);
var rm=matchMedia('(prefers-reduced-motion: reduce)').matches,skip=/^\\/(admin|verify-email|reset-password)/.test(location.pathname);
if(!rm&&!skip){d.setAttribute('data-intro','1')}}catch(e){}})();`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [latest] = await getAnnouncements(1).catch(() => []);
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: bootstrap() }} />
      </head>
      <body>
        <Intro />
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
        <CookieConsent analyticsId={process.env.GOOGLE_ANALYTICS_ID ?? ""} />
      </body>
    </html>
  );
}

void SITE;
