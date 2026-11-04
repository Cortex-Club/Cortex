"use client";

import { AutoForm } from "@/components/ui/auto-form";

export function LoginForm({ next }: { next: string }) {
  return (
    <AutoForm
      url="/api/auth/login"
      submitLabel="Sign in"
      successMessage="Signed in."
      redirect={next}
      hard
      fields={[
        { name: "email", label: "Email", type: "email", autoComplete: "email", required: true },
        { name: "password", label: "Password", type: "password", autoComplete: "current-password", required: true },
      ]}
    />
  );
}
