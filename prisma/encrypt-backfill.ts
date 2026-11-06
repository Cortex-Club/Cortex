/**
 * One-time (and safe to re-run) encryption of private columns written before field encryption existed.
 * Rows already in the "enc:v1:" format are skipped.
 *
 *   npm run db:encrypt                                   # local database
 *   npm run db:encrypt:production   # production (.env.production must hold DATABASE_URL and DATA_ENCRYPTION_KEY)
 */
import { db, ENCRYPTED_FIELDS } from "../src/lib/db";
import { isEncrypted } from "../src/lib/crypto";

const TABLE: Record<keyof typeof ENCRYPTED_FIELDS, string> = {
  user: "User",
  profile: "Profile",
  membershipApplication: "MembershipApplication",
  eventRegistration: "EventRegistration",
};

async function main() {
  const host = new URL(process.env.DATABASE_URL ?? "postgresql://localhost/").hostname;
  const local = ["localhost", "127.0.0.1", "::1"].includes(host);
  // Without the real key, a non-local database would be encrypted with the development key and become unreadable in production.
  if (!local && !process.env.DATA_ENCRYPTION_KEY?.trim()) throw new Error("Refusing to encrypt a non-local database without DATA_ENCRYPTION_KEY.");

  for (const [model, fields] of Object.entries(ENCRYPTED_FIELDS) as [keyof typeof ENCRYPTED_FIELDS, readonly string[]][]) {
    // Column and table names come from the constants above, never from input.
    const cols = fields.map((f) => `"${f}"`).join(", ");
    const pending = fields.map((f) => `("${f}" IS NOT NULL AND "${f}" NOT LIKE 'enc:v1:%')`).join(" OR ");
    const rows = await db.$queryRawUnsafe<Record<string, string | null>[]>(`SELECT "id", ${cols} FROM "${TABLE[model]}" WHERE ${pending}`);
    for (const row of rows) {
      // Only columns still in plaintext: writes always encrypt, so passing an encrypted column would double-encrypt it.
      const data = Object.fromEntries(fields.filter((f) => row[f] != null && !isEncrypted(row[f]!)).map((f) => [f, row[f]]));
      // The client's write hook encrypts these on the way in.
      await (db[model] as unknown as { update: (a: object) => Promise<unknown> }).update({ where: { id: row.id }, data });
    }
    console.log(`${TABLE[model]}: encrypted ${rows.length} row(s)`);
  }
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
