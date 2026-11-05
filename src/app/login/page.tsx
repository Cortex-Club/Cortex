import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { safePath } from "@/lib/utils";
import { OAUTH_ERRORS, OAuthButtons } from "@/components/auth/oauth-buttons";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in", description: "Sign in to your CORTEX account.", robots: { index: false, follow: false } };

function safeNext(n?: string, slug?: string | null) {
  return safePath(n) ?? (slug ? `/members/${slug === "{profileSlug}" ? slug : encodeURIComponent(slug)}` : "/dashboard");
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; oauth_error?: string }> }) {
  const { next, oauth_error } = await searchParams;
  const viewer = await getViewer();
  if (viewer) redirect(safeNext(next, viewer.slug));
  return (
    <div className="container">
      <div className="card auth-card">
        <span className="eyebrow">Welcome back</span>
        <h1 style={{ fontSize: "1.6rem" }}>Sign in</h1>
        {oauth_error && <p className="alert" role="alert">{OAUTH_ERRORS[oauth_error] ?? OAUTH_ERRORS.failed}</p>}
        <OAuthButtons next={safePath(next) ?? undefined} />
        <LoginForm next={safeNext(next, "{profileSlug}")} />
        <p className="small muted" style={{ marginTop: 20 }}>
          <Link href="/forgot-password" className="link">Forgot your password?</Link> · New here? <Link href="/register" className="link">Create an account</Link>
        </p>
      </div>
    </div>
  );
}
