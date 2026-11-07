import { NextResponse, type NextRequest } from "next/server";

// Per-request nonce CSP. Next.js reads the nonce from the request's CSP header and applies it to its own
// scripts; the root layout passes it to our inline bootstrap and the analytics <Script> tags.
// 'strict-dynamic' lets nonce'd scripts (gtag.js) load their own children. style-src keeps 'unsafe-inline'
// without a nonce on purpose: a nonce there would make browsers ignore 'unsafe-inline' and block React style attributes.
// Development is left without a CSP (HMR and React's dev tooling need eval).
export function proxy(request: NextRequest) {
  if (process.env.NODE_ENV !== "production") return NextResponse.next();

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://www.googletagmanager.com`,
    "script-src-attr 'none'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    "connect-src 'self' https://www.google-analytics.com https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com",
    "upgrade-insecure-requests",
    "report-uri /api/csp-report",
  ].join("; ");

  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", csp);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: [{
    // Pages only: skip the API, static assets, uploaded media and metadata images.
    source: "/((?!api|_next/static|_next/image|media/|icon.svg|favicon.ico|opengraph-image|twitter-image|robots.txt|sitemap.xml|llms.txt).*)",
    missing: [
      { type: "header", key: "next-router-prefetch" },
      { type: "header", key: "purpose", value: "prefetch" },
    ],
  }],
};
