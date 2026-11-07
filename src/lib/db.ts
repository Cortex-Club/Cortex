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

function createClient() {
  const url = new URL(process.env.DATABASE_URL ?? "postgresql://localhost/cortex");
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
    adapter: new PrismaPg({ connectionString: url.toString(), ...(max ? { max } : {}) }),
    log: process.env.PRISMA_LOG ? ["query", "warn", "error"] : ["warn", "error"],
  }));
}

export const db = g.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") g.prisma = db;
