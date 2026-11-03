import { processOutbox } from "@/lib/email";

export function startEmailWorker() {
  // A timer in Vercel runs once per warm function instance, creating duplicate
  // database polling and consuming connections. Vercel should invoke the
  // authenticated /api/cron/email route through an external scheduler instead.
  if (process.env.VERCEL === "1") return;

  const g = globalThis as unknown as { __cortexMailTimer?: NodeJS.Timeout };
  if (g.__cortexMailTimer) return;
  g.__cortexMailTimer = setInterval(() => void processOutbox().catch((e) => console.error("[email] worker", e)), 60_000);
  g.__cortexMailTimer.unref?.();
}
