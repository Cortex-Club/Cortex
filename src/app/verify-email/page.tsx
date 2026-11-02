import type { Metadata } from "next";
import { getViewer } from "@/lib/auth";
import { VerifyPanel } from "./verify-panel";

export const metadata: Metadata = { title: "Verify your email" };

export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  const v = await getViewer();
  return (
    <div className="container">
      <div className="card auth-card">
        <span className="eyebrow">Email verification</span>
        <h1 style={{ fontSize: "1.6rem" }}>Verify your email</h1>
        <VerifyPanel token={token} signedIn={!!v} verified={!!v?.emailVerified} email={v?.email} />
      </div>
    </div>
  );
}
