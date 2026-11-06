"use client";

import { AutoForm } from "@/components/ui/auto-form";

/** `next` goes to the server, which answers with where to go: there, or the two-factor code page first. */
export function LoginForm({ next }: { next: string }) {
  return (
    <AutoForm
      url="/api/auth/login"
      submitLabel="Sign in"
      successMessage="One moment…"
      extra={{ next }}
      redirect="{dest}"
      hard
      fields={[
        { name: "email", label: "Email", type: "email", autoComplete: "email", required: true },
        { name: "password", label: "Password", type: "password", autoComplete: "current-password", required: true },
      ]}
    />
  );
}
