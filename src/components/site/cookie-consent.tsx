"use client";

import Script from "next/script";
import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

type Choice = "accepted" | "rejected";
const STORAGE_KEY = "cortex-cookie-choice";
// These pages carry a live reset/verify token in their address (or in ?next=). gtag reports the full page URL, so
// Google Analytics must never start on them.
const TOKEN_PAGES = /^\/(reset-password|verify-email|login|welcome|events\/confirm)(\/|$)/;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    __cortexAnalyticsInitialized?: boolean;
  }
}

export function CookieConsent({ analyticsId, nonce }: { analyticsId: string; nonce?: string }) {
  const [choice, setChoice] = useState<Choice | null>(null);
  const [editing, setEditing] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored === "accepted" || stored === "rejected") setChoice(stored);
    } finally {
      setReady(true);
    }
    const open = () => setEditing(true);
    window.addEventListener("cortex:cookie-settings", open);
    return () => window.removeEventListener("cortex:cookie-settings", open);
  }, []);

  function save(next: Choice) {
    try { localStorage.setItem(STORAGE_KEY, next); } catch {}
    setChoice(next);
    setEditing(false);
    if (window.gtag) window.gtag("consent", "update", { analytics_storage: next === "accepted" ? "granted" : "denied", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" });
  }

  const show = ready && (choice === null || editing);
  const pathname = usePathname();
  const safeId = /^G-[A-Z0-9]+$/i.test(analyticsId) && !TOKEN_PAGES.test(pathname ?? "") ? analyticsId : "";

  return <>
    {ready && choice === "accepted" && safeId && <>
      <Script id="cortex-ga-init" strategy="afterInteractive" nonce={nonce}>{`
        window.dataLayer = window.dataLayer || [];
        window.gtag = window.gtag || function(){window.dataLayer.push(arguments);};
        if (!window.__cortexAnalyticsInitialized) {
          window.gtag('js', new Date());
          window.gtag('consent', 'default', {analytics_storage:'denied', ad_storage:'denied', ad_user_data:'denied', ad_personalization:'denied'});
          window.__cortexAnalyticsInitialized = true;
        }
        window.gtag('consent', 'update', {analytics_storage:'granted', ad_storage:'denied', ad_user_data:'denied', ad_personalization:'denied'});
        window.gtag('config', '${safeId}', {allow_google_signals:false, allow_ad_personalization_signals:false});
      `}</Script>
      <Script id="cortex-ga-src" nonce={nonce} src={`https://www.googletagmanager.com/gtag/js?id=${safeId}`} strategy="afterInteractive" />
    </>}
    {/* A non-modal dialog: role="dialog" is not allowed on <aside>, so this is a <div>. */}
    {show && <div className="cookie-consent" role="dialog" aria-modal="false" aria-label="Cookie preferences">
      <div className="cookie-consent-copy"><strong>Choose optional analytics</strong><p>Essential storage keeps sign-in and site preferences working. If configured, Google Analytics loads only after you accept. <Link href="/privacy">Privacy policy</Link></p></div>
      <div className="cookie-consent-actions">
        <button type="button" className="btn sm" onClick={() => save("rejected")}>Reject optional</button>
        <button type="button" className="btn sm primary" onClick={() => save("accepted")}>Accept analytics</button>
      </div>
    </div>}
  </>;
}

export function CookieSettingsButton() {
  return <button type="button" className="cookie-settings-link" onClick={() => window.dispatchEvent(new Event("cortex:cookie-settings"))}>Cookie settings</button>;
}
