// Starts Next with the main project's .env loaded, so both apps share one database configuration.
// (--env-file can't be used: Next forwards node flags through NODE_OPTIONS, which rejects it.)
import { createRequire } from "node:module";
try { process.loadEnvFile("../.env"); } catch {}
process.argv = [process.argv[0], "next", ...process.argv.slice(2)];
createRequire(import.meta.url)("next/dist/bin/next");
