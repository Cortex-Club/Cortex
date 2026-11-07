import QRCode from "qrcode";
import { db } from "@/lib/db";
import { randomToken, sha256 } from "@/lib/crypto";
import { otpauthUrl, verifyTotp } from "@/lib/totp";
import { parseJson } from "@/lib/utils";

const normalize = (code: string) => code.trim().toLowerCase().replace(/[\s-]/g, "");

/** Ten one-time recovery codes, shown once; only their hashes are stored. */
export function newRecoveryCodes() {
  const codes = Array.from({ length: 10 }, () => randomToken(6).toLowerCase().replace(/[^a-z0-9]/g, "x").slice(0, 8)).map((c) => `${c.slice(0, 4)}-${c.slice(4)}`);
  return { codes, hashes: JSON.stringify(codes.map((c) => sha256(normalize(c)))) };
}

export async function setupQr(email: string, secret: string) {
  return QRCode.toString(otpauthUrl(email, secret), { type: "svg", margin: 1, errorCorrectionLevel: "M" });
}

/**
 * Checks an authenticator code, or else a recovery code, against the user's enabled 2FA, and consumes it.
 * Both writes are compare-and-swap, so two requests racing with the same code cannot both pass.
 */
export async function consumeSecondFactor(userId: string, code: string): Promise<boolean> {
  const u = await db.user.findUnique({ where: { id: userId }, select: { totpSecret: true, totpEnabledAt: true, totpLastStep: true, recoveryCodes: true } });
  if (!u?.totpSecret || !u.totpEnabledAt) return false;

  const step = verifyTotp(u.totpSecret, code, u.totpLastStep);
  if (step !== null) {
    const r = await db.user.updateMany({ where: { id: userId, OR: [{ totpLastStep: null }, { totpLastStep: { lt: step } }] }, data: { totpLastStep: step } });
    return r.count === 1;
  }

  const hashes = parseJson<string[]>(u.recoveryCodes, []);
  const h = sha256(normalize(code));
  if (!hashes.includes(h)) return false;
  const r = await db.user.updateMany({ where: { id: userId, recoveryCodes: u.recoveryCodes }, data: { recoveryCodes: JSON.stringify(hashes.filter((x) => x !== h)) } });
  return r.count === 1;
}

export const twoFactorOff = { totpSecret: null, totpEnabledAt: null, totpLastStep: null, recoveryCodes: "[]" } as const;
