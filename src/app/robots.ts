import type { MetadataRoute } from "next";

const SITE_URL = process.env.APP_URL ?? (process.env.NODE_ENV === "production" ? "https://cortex-club-website.vercel.app" : "http://localhost:3000");

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin/", "/dashboard/", "/api/"] },
    sitemap: `${SITE_URL.replace(/\/$/, "")}/sitemap.xml`,
    host: SITE_URL.replace(/\/$/, ""),
  };
}
