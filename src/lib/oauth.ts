import crypto from "node:crypto";
import { HttpError } from "./auth";
import { appUrl } from "./utils";

/*
 * Google and GitHub sign-in: OAuth 2.0 authorization code flow with PKCE (S256), on plain fetch.
 * A provider is only offered when both its client id and secret are set.
 */

export const PROVIDERS = ["google", "github"] as const;
export type Provider = (typeof PROVIDERS)[number];
/** `login` is the GitHub handle (null for Google); `avatarUrl` is the provider's profile photo, imported on sign-up. */
export type Identity = { id: string; email: string | null; emailVerified: boolean; name: string | null; login: string | null; avatarUrl: string | null };

const CONFIG = {
  google: { authorize: "https://accounts.google.com/o/oauth2/v2/auth", token: "https://oauth2.googleapis.com/token", api: "https://openidconnect.googleapis.com", scope: "openid email profile", env: "GOOGLE" },
  github: { authorize: "https://github.com/login/oauth/authorize", token: "https://github.com/login/oauth/access_token", api: "https://api.github.com", scope: "read:user user:email", env: "GITHUB" },
} as const;

/**
 * End-to-end tests swap the real providers for the fake one in src/server/routes/oauth-stub.ts. It needs
 * OAUTH_TEST_STUB=1 *and* a localhost APP_URL, so it can never switch on for the deployed site.
 */
export function oauthStubEnabled(): boolean {
  if (process.env.OAUTH_TEST_STUB !== "1") return false;
  // Same origin the redirect URIs use, so the stub can only ever point at this local machine.
  return ["localhost", "127.0.0.1"].includes(new URL(appUrl()).hostname);
}

function endpoints(p: Provider) {
  if (!oauthStubEnabled()) return CONFIG[p];
  const base = `${appUrl()}/api/test/oauth/${p}`;
  return { ...CONFIG[p], authorize: `${base}/authorize`, token: `${base}/token`, api: base };
}

export const isProvider = (p: string): p is Provider => (PROVIDERS as readonly string[]).includes(p);

function creds(p: Provider) {
  const id = process.env[`${CONFIG[p].env}_CLIENT_ID`]?.trim();
  const secret = process.env[`${CONFIG[p].env}_CLIENT_SECRET`]?.trim();
  return id && secret ? { id, secret } : null;
}

export const enabledProviders = (): Provider[] => PROVIDERS.filter((p) => creds(p));
export const redirectUri = (p: Provider) => `${appUrl()}/api/auth/oauth/${p}/callback`;
export const pkceChallenge = (verifier: string) => crypto.createHash("sha256").update(verifier).digest("base64url");

export function authUrl(p: Provider, state: string, verifier: string): string {
  const c = creds(p);
  if (!c) throw new HttpError(404, "This sign-in method is not available.");
  const u = new URL(endpoints(p).authorize);
  u.search = new URLSearchParams({
    client_id: c.id,
    redirect_uri: redirectUri(p),
    response_type: "code",
    scope: CONFIG[p].scope,
    state,
    code_challenge: pkceChallenge(verifier),
    code_challenge_method: "S256",
    ...(p === "google" ? { prompt: "select_account" } : { allow_signup: "true" }),
  }).toString();
  return u.toString();
}

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) throw new HttpError(502, "The sign-in provider did not respond correctly.");
  return (await res.json()) as T;
}

export async function fetchIdentity(p: Provider, code: string, verifier: string): Promise<Identity> {
  const c = creds(p);
  if (!c) throw new HttpError(404, "This sign-in method is not available.");
  const ep = endpoints(p);
  const tok = await json<{ access_token?: string }>(await fetch(ep.token, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
    body: new URLSearchParams({ client_id: c.id, client_secret: c.secret, code, redirect_uri: redirectUri(p), grant_type: "authorization_code", code_verifier: verifier }),
    signal: AbortSignal.timeout(10_000),
  }));
  if (!tok.access_token) throw new HttpError(400, "Sign-in was not completed.");
  const auth = { authorization: `Bearer ${tok.access_token}`, "user-agent": "cortex-website", accept: "application/json" };
  const get = <T>(url: string) => fetch(url, { headers: auth, signal: AbortSignal.timeout(10_000) }).then((r) => json<T>(r));

  if (p === "google") {
    const u = await get<{ sub: string; email?: string; email_verified?: boolean; name?: string; picture?: string }>(`${ep.api}/v1/userinfo`);
    return { id: u.sub, email: u.email?.toLowerCase() ?? null, emailVerified: u.email_verified === true, name: u.name ?? null, login: null, avatarUrl: u.picture ?? null };
  }
  const [u, emails] = await Promise.all([
    get<{ id: number; login: string; name: string | null; avatar_url?: string }>(`${ep.api}/user`),
    get<{ email: string; primary: boolean; verified: boolean }[]>(`${ep.api}/user/emails`),
  ]);
  const primary = emails.find((e) => e.primary && e.verified) ?? emails.find((e) => e.verified);
  return { id: String(u.id), email: primary?.email.toLowerCase() ?? null, emailVerified: !!primary, name: u.name || u.login, login: u.login, avatarUrl: u.avatar_url ?? null };
}
