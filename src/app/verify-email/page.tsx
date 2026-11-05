import type { Metadata } from "next";
import { getViewer } from "@/lib/auth";
import { VerifyPanel } from "./verify-panel";
import { AuthScene } from "@/components/auth/auth-scene";

export const metadata: Metadata = { title: "Verify your email", description: "Verify the email address associated with your CORTEX account.", robots: { index: false, follow: false } };

export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  const v = await getViewer();
  return (
    <AuthScene>
        <span className="eyebrow">Email verification</span>
        <h1>Verify your email</h1>
        <VerifyPanel token={token} signedIn={!!v} verified={!!v?.emailVerified} email={v?.email} />
    </AuthScene>
  );
}
