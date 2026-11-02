import crypto from "node:crypto";

// Server-only helpers. Kept out of utils.ts so client components can import utils without bundling node:crypto.
export const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString("base64url");
export const sha256 = (v: string) => crypto.createHash("sha256").update(v).digest("hex");
