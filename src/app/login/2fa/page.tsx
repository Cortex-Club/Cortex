import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { safePath } from "@/lib/utils";
import { AutoForm } from "@/components/ui/auto-form";
import { AuthScene } from "@/components/auth/auth-scene";

export const metadata: Metadata = { title: "Two-factor login", robots: { index: false, follow: false } };

export default async function TwoFactorPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safePath((await searchParams).next) ?? "/dashboard";
  if (await getViewer()) redirect(next);
  return (
    <AuthScene>
      <span className="eyebrow">One more step</span>
      <h1>Enter your code</h1>
      <p className="muted auth-sub">Open your authenticator app and enter the 6-digit code for CORTEX. Lost your phone? Use one of your recovery codes instead.</p>
      <AutoForm
        url="/api/auth/login/2fa"
        submitLabel="Verify"
        successMessage="Signed in."
        redirect={next}
        hard
        fields={[{ name: "code", label: "Code", type: "text", autoComplete: "one-time-code", required: true, placeholder: "123456" }]}
      />
      <p className="small muted auth-foot"><Link href="/login" className="link">Start over</Link> · No phone and no recovery codes? Ask a CORTEX administrator to reset two-factor login.</p>
    </AuthScene>
  );
}
