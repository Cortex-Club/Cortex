import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { AutoForm } from "@/components/ui/auto-form";
import { OAuthButtons } from "@/components/auth/oauth-buttons";

export const metadata: Metadata = { title: "Create account", description: "Create a CORTEX learner account to read, discuss and follow learning roadmaps.", robots: { index: false, follow: false } };

export default async function RegisterPage() {
  if (await getViewer()) redirect("/dashboard");
  return (
    <div className="container">
      <div className="card auth-card">
        <span className="eyebrow">Join the community</span>
        <h1 style={{ fontSize: "1.6rem" }}>Create account</h1>
        <p className="muted small">Create a Learner account with any email address — a college address is not required. Verify your email first, then apply to become a CORTEX Community member whenever you like.</p>
        <OAuthButtons verb="Sign up" />
        <AutoForm
          url="/api/auth/register"
          submitLabel="Create account"
          redirect="/verify-email"
          hard
          fields={[
            { name: "name", label: "Full name", autoComplete: "name", required: true },
            { name: "email", label: "Email", type: "email", autoComplete: "email", required: true },
            { name: "password", label: "Password", type: "password", autoComplete: "new-password", required: true, help: "At least 10 characters, with a letter and a number." },
          ]}
        />
        <p className="small muted" style={{ marginTop: 20 }}>Already registered? <Link href="/login" className="link">Sign in</Link></p>
      </div>
    </div>
  );
}
