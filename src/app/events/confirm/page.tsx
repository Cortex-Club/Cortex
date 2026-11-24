import type { Metadata } from "next";
import { AuthScene } from "@/components/auth/auth-scene";
import { ConfirmSeat } from "./confirm-seat";

export const metadata: Metadata = { title: "Confirm your event place", robots: { index: false, follow: false } };

export default async function ConfirmSeatPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return (
    <AuthScene>
      <span className="eyebrow">Event registration</span>
      <h1>Confirm your place</h1>
      <ConfirmSeat token={token} />
    </AuthScene>
  );
}
