import { processOutbox } from "@/lib/email";

export function startEmailWorker() {
  const g = globalThis as unknown as { __cortexMailTimer?: NodeJS.Timeout };
  if (g.__cortexMailTimer) return;
  g.__cortexMailTimer = setInterval(() => void processOutbox().catch((e) => console.error("[email] worker", e)), 60_000);
  g.__cortexMailTimer.unref?.();
}
