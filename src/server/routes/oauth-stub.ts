import { getCookie } from "hono/cookie";
import { HttpError } from "@/lib/auth";
import { isProvider, oauthStubEnabled } from "@/lib/oauth";
import { appUrl } from "@/lib/utils";
import { router } from "../core";

/**
 * A fake Google/GitHub for end-to-end tests (only mounted when oauthStubEnabled()). The test puts the identity it
 * wants in the `oauth_stub` cookie as base64url JSON { id, email, verified, name }; "authorize" hands it back as the code,
 * "token" turns the code into the access token, and the user-info routes answer in each provider's real shape.
 */
export const oauthStub = router();

type StubIdentity = { id: string; email: string | null; verified: boolean; name: string };
const decode = (t: string | undefined): StubIdentity => {
  try { return JSON.parse(Buffer.from(t ?? "", "base64url").toString("utf8")) as StubIdentity; } catch { throw new HttpError(401, "Bad stub token."); }
};
const bearer = (h: string | undefined) => decode(h?.replace(/^Bearer /, ""));

oauthStub.use("*", async (_c, next) => {
  if (!oauthStubEnabled()) throw new HttpError(404, "Not found.");
  await next();
});

const AVATAR = () => `${appUrl()}/api/test/oauth/avatar.png`;
// A 1×1 red PNG standing in for the provider's profile photo.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==", "base64");
oauthStub.get("/avatar.png", (c) => c.body(new Uint8Array(PNG), 200, { "content-type": "image/png" }));

oauthStub.get("/:provider/authorize", (c) => {
  if (!isProvider(c.req.param("provider"))) throw new HttpError(404, "Not found.");
  const raw = getCookie(c, "oauth_stub");
  const back = new URL(c.req.query("redirect_uri") ?? "/");
  back.searchParams.set("state", c.req.query("state") ?? "");
  if (!raw) back.searchParams.set("error", "access_denied");
  else back.searchParams.set("code", raw);
  return c.redirect(back.toString());
});

oauthStub.post("/:provider/token", async (c) => {
  const form = await c.req.parseBody();
  return c.json({ access_token: String(form.code ?? ""), token_type: "bearer" });
});

oauthStub.get("/google/v1/userinfo", (c) => {
  const u = bearer(c.req.header("authorization"));
  return c.json({ sub: u.id, email: u.email, email_verified: u.verified, name: u.name, picture: AVATAR() });
});
oauthStub.get("/github/user", (c) => {
  const u = bearer(c.req.header("authorization"));
  return c.json({ id: Number(u.id.replace(/\D/g, "")) || 1, login: u.name.replace(/\s+/g, "-").toLowerCase(), name: u.name, avatar_url: AVATAR() });
});
oauthStub.get("/github/user/emails", (c) => {
  const u = bearer(c.req.header("authorization"));
  return c.json(u.email ? [{ email: u.email, primary: true, verified: u.verified }] : []);
});
