import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in", description: "Sign in to your CORTEX account.", robots: { index: false, follow: false } };

function safeNext(n?: string, slug?: string | null) {
  return n && n.startsWith("/") && !n.startsWith("//") ? n : slug ? `/members/${slug === "{profileSlug}" ? slug : encodeURIComponent(slug)}` : "/dashboard";
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const viewer = await getViewer();
  if (viewer) redirect(safeNext(next, viewer.slug));
  return (
    <div className="container">
      <div className="card auth-card">
        <span className="eyebrow">Welcome back</span>
        <h1 style={{ fontSize: "1.6rem" }}>Sign in</h1>
        <LoginForm next={safeNext(next, "{profileSlug}")} />
        <p className="small muted" style={{ marginTop: 20 }}>
          <Link href="/forgot-password" className="link">Forgot your password?</Link> · New here? <Link href="/register" className="link">Create an account</Link>
        </p>
      </div>
    </div>
  );
}
