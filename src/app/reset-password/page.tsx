import type { Metadata } from "next";
import Link from "next/link";
import { AutoForm } from "@/components/ui/auto-form";

export const metadata: Metadata = { title: "Choose a new password", description: "Set a new password for your CORTEX account.", robots: { index: false, follow: false } };

export default async function ResetPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return (
    <div className="container">
      <div className="card auth-card">
        <span className="eyebrow">Account recovery</span>
        <h1 style={{ fontSize: "1.6rem" }}>Choose a new password</h1>
        {token ? (
          <AutoForm
            url="/api/auth/reset-password"
            extra={{ token }}
            submitLabel="Update password"
            redirect="/login"
            successMessage="Password updated. Redirecting to sign in…"
            fields={[{ name: "password", label: "New password", type: "password", autoComplete: "new-password", required: true, help: "At least 10 characters, with a letter and a number." }]}
          />
        ) : (
          <p className="alert">This link is missing its token. <Link href="/forgot-password" className="link">Request a new one</Link>.</p>
        )}
      </div>
    </div>
  );
}
