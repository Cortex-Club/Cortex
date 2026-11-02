// Starts the email retry worker inside the Node server process. External schedulers can also call
// POST /api/cron/email with the CRON_SECRET bearer token.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startEmailWorker } = await import("./instrumentation-node");
    startEmailWorker();
  }
}
