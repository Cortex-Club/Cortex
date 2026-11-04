// Same Hono API as the main site, served from this app so the browser stays same-origin.
export { GET, POST, PUT, PATCH, DELETE, OPTIONS } from "@/app/api/[[...route]]/route";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
