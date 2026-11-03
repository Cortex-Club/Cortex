import type { Metadata } from "next";
import { AutoForm } from "@/components/ui/auto-form";

export const metadata: Metadata = { title: "Forgot password", description: "Request a secure password reset link for your CORTEX account.", robots: { index: false, follow: false } };

export default function ForgotPage() {
  return (
    <div className="container">
      <div className="card auth-card">
        <span className="eyebrow">Account recovery</span>
        <h1 style={{ fontSize: "1.6rem" }}>Reset your password</h1>
        <p className="muted small">Enter your account email. If it exists, we send a reset link valid for one hour.</p>
        <AutoForm url="/api/auth/forgot-password" submitLabel="Send reset link" refresh={false} reset successMessage="If that email has an account, a reset link is on its way." fields={[{ name: "email", label: "Email", type: "email", autoComplete: "email", required: true }]} />
      </div>
    </div>
  );
}
