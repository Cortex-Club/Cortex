"use client";

import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";

// Reset and verify links carry a live token in the query string: report page addresses without it.
const noQuery = <T extends { url: string }>(e: T) => ({ ...e, url: e.url.split("?")[0]! });

export function SiteAnalytics() {
  return <><Analytics beforeSend={noQuery} /><SpeedInsights beforeSend={noQuery} /></>;
}
