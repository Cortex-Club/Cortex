import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { safePath } from "@/lib/utils";
import { OAUTH_ERRORS, OAuthButtons } from "@/components/auth/oauth-buttons";
import { LoginForm } from "./login-form";
import { AuthScene } from "@/components/auth/auth-scene";

export const metadata: Metadata = { title: "Sign in", description: "Sign in to your CORTEX account to register for events, follow learning roadmaps and apply for membership.", robots: { index: true, follow: false } }; // indexable so Google can offer "Sign in" as a sitelink; links stay unfollowed

function safeNext(n?: string, slug?: string | null) {
  return safePath(n) ?? (slug ? `/members/${slug === "{profileSlug}" ? slug : encodeURIComponent(slug)}` : "/dashboard");
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; oauth_error?: string }> }) {
  const { next, oauth_error } = await searchParams;
  const viewer = await getViewer();
  if (viewer) redirect(safeNext(next, viewer.slug));
  return (
    <AuthScene>
        <h1>Sign in</h1>
        <p className="muted auth-sub">Pick up where you left off: your roadmaps, events and community.</p>
        {oauth_error && <p className="alert" role="alert">{OAUTH_ERRORS[oauth_error] ?? OAUTH_ERRORS.failed}</p>}
        <OAuthButtons next={safePath(next) ?? undefined} />
        <LoginForm next={safeNext(next, "{profileSlug}")} />
        <p className="small muted auth-foot">
          <Link href="/forgot-password" className="link">Forgot your password?</Link> · New here? <Link href="/register" className="link">Create an account</Link>
        </p>
    </AuthScene>
  );
}
