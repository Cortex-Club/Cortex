import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { decryptField, encryptField } from "./crypto";

/** A row that cannot be decrypted (corrupt, or written under another key) is logged and read as empty, so one bad
 *  value cannot take down a whole list page. */
function readField<T extends string | null>(stored: T): T {
  try {
    return decryptField(stored);
  } catch {
    console.error("[db] could not decrypt a stored field; returning it empty");
    return (stored === null ? null : "") as T;
  }
}

// Next.js loads .env itself; standalone scripts (seeds, tests) need it loaded here since Prisma 7 stopped doing it.
if (!process.env.DATABASE_URL) try { process.loadEnvFile(); } catch {}

/**
 * Private columns, encrypted at rest. Writes are encrypted and reads decrypted here, for every query in the app,
 * so no caller can forget. Filtering or sorting on these columns does not work (ciphertext is randomised).
 * ponytail: covers top-level create/update/upsert on these models; a nested write (e.g. user.create with
 * profile: { create: { contactPhone } }) would bypass it. None exist; add the model's hook there if one appears.
 */
export const ENCRYPTED_FIELDS = {
  user: ["totpSecret"],
  profile: ["contactEmail", "contactPhone"],
  membershipApplication: ["collegeEmail", "experience", "motivation", "answers"],
  eventRegistration: ["answers"],
} as const;

type Row = Record<string, unknown>;
function encryptData(data: unknown, fields: readonly string[]) {
  for (const d of (Array.isArray(data) ? data : data ? [data] : []) as Row[]) {
    for (const f of fields) {
      const v = d[f];
      if (typeof v === "string") d[f] = encryptField(v);
      else if (v && typeof v === "object" && typeof (v as Row).set === "string") (v as Row).set = encryptField((v as Row).set as string);
    }
  }
}
const encryptWrites = (fields: readonly string[]) => ({
  $allOperations({ args, query }: { args: unknown; query: (a: unknown) => Promise<unknown> }) {
    const a = args as Row;
    encryptData(a.data, fields);
    encryptData(a.create, fields);
    encryptData(a.update, fields);
    return query(args);
  },
});
const decryptRead = <F extends string>(field: F) => ({ needs: { [field]: true } as { [K in F]: true }, compute: (r: { [K in F]: string | null }) => readField(r[field]) });

function withFieldEncryption(client: PrismaClient) {
  return client.$extends({
    query: {
      user: encryptWrites(ENCRYPTED_FIELDS.user),
      profile: encryptWrites(ENCRYPTED_FIELDS.profile),
      membershipApplication: encryptWrites(ENCRYPTED_FIELDS.membershipApplication),
      eventRegistration: encryptWrites(ENCRYPTED_FIELDS.eventRegistration),
    },
    result: {
      user: { totpSecret: decryptRead("totpSecret") },
      profile: { contactEmail: decryptRead("contactEmail"), contactPhone: decryptRead("contactPhone") },
      membershipApplication: {
        collegeEmail: decryptRead("collegeEmail"),
        experience: decryptRead("experience"),
        motivation: { needs: { motivation: true }, compute: (r: { motivation: string }) => readField(r.motivation) },
        answers: { needs: { answers: true }, compute: (r: { answers: string }) => readField(r.answers) },
      },
      eventRegistration: { answers: { needs: { answers: true }, compute: (r: { answers: string }) => readField(r.answers) } },
    },
  });
}

type Db = ReturnType<typeof withFieldEncryption>;
const g = globalThis as unknown as { prisma?: Db };

/**
 * TLS for the database connection. node-pg sends everything in plain text unless told otherwise, so a remote
 * database is always encrypted here. With Supabase's CA certificate in DATABASE_CA_CERT (PEM; "\n" escapes are
 * fine) the server's certificate is verified too, which also stops an impostor server; without it the link is
 * encrypted but unverified. A local database (dev, CI) stays plain. DATABASE_SSL=off is the escape hatch.
 */
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
export function databaseSsl(hostname: string, env: Record<string, string | undefined> = process.env): false | { rejectUnauthorized: boolean; ca?: string } {
  if (LOCAL_HOSTS.has(hostname) || env.DATABASE_SSL === "off") return false;
  const ca = env.DATABASE_CA_CERT?.replace(/\\n/g, "\n").trim();
  return ca ? { rejectUnauthorized: true, ca } : { rejectUnauthorized: false };
}

function createClient() {
  const url = new URL(process.env.DATABASE_URL ?? "postgresql://localhost/cortex");
  // TLS is set from databaseSsl() alone: an sslmode in the URL would override it inside node-pg (and its
  // sslmode=require now means full verification, which fails without the CA).
  for (const p of ["sslmode", "ssl", "sslrootcert", "sslcert", "sslkey", "uselibpqcompat"]) url.searchParams.delete(p);
  const ssl = databaseSsl(url.hostname);
  if (ssl && !ssl.rejectUnauthorized && process.env.NODE_ENV === "production") {
    console.warn("[db] connection is encrypted but the server certificate is not verified: set DATABASE_CA_CERT");
  }
  let max: number | undefined;
  // Vercel runs short-lived serverless functions. Supabase's session pooler (5432) has a small per-role
  // connection cap, so use transaction pooling (6543) and a small pool for runtime traffic. node-pg uses
  // unnamed prepared statements, which the transaction pooler supports.
  if (url.hostname.endsWith(".pooler.supabase.com") && url.port === "5432") {
    url.port = "6543";
    // The public pages issue a few parallel reads, so keep enough local
    // concurrency to avoid serializing every query while staying conservative.
    max = 3;
  }
  return withFieldEncryption(new PrismaClient({
    adapter: new PrismaPg({ connectionString: url.toString(), ssl, ...(max ? { max } : {}) }),
    log: process.env.PRISMA_LOG ? ["query", "warn", "error"] : ["warn", "error"],
  }));
}

export const db = g.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") g.prisma = db;
