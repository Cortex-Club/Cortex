import type { Metadata } from "next";
import { db } from "@/lib/db";
import { Act } from "@/components/ui/act";
import { GithubLogo, GoogleLogo } from "@phosphor-icons/react/ssr";
import { OAUTH_ERRORS } from "@/components/auth/oauth-buttons";
import { PROVIDERS, enabledProviders } from "@/lib/oauth";
import { Section, SettingsHead, settingsViewer } from "../shared";

export const metadata: Metadata = { title: "Connected accounts", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const PROVIDER_UI = { google: { label: "Google", Icon: GoogleLogo }, github: { label: "GitHub", Icon: GithubLogo } } as const;

export default async function ConnectionSettings({ searchParams }: { searchParams: Promise<{ oauth_error?: string; oauth_linked?: string }> }) {
  const { oauth_error, oauth_linked } = await searchParams;
  const v = await settingsViewer("/dashboard/settings/connections");
  const accounts = await db.oAuthAccount.findMany({ where: { userId: v.id }, select: { provider: true, email: true } });
  const enabled = enabledProviders();
  const connected = PROVIDERS.filter((pr) => enabled.includes(pr) || accounts.some((a) => a.provider === pr));
  return (
    <>
      <SettingsHead title="Connected accounts" />
      <Section id="s-oauth" title="Sign-in methods" desc="Sign in with these instead of a password.">
        {oauth_error && <p className="alert" role="alert">{OAUTH_ERRORS[oauth_error] ?? OAUTH_ERRORS.failed}</p>}
        {oauth_linked && <p className="alert ok" role="status">Connected.</p>}
        {connected.length ? (
          <ul className="connected">
            {connected.map((pr) => {
              const acc = accounts.find((a) => a.provider === pr);
              const { label, Icon } = PROVIDER_UI[pr];
              return (
                <li key={pr}>
                  <span className="connected-name"><Icon size={18} aria-hidden="true" />{label}{acc?.email && <span className="muted small" style={{ fontWeight: 400 }}>{acc.email}</span>}</span>
                  {acc ? (
                    <Act url={`/api/me/oauth/${pr}`} method="DELETE" confirm={`Disconnect ${label}?`}>Disconnect</Act>
                  ) : (
                    <a className="btn sm" href={`/api/auth/oauth/${pr}/start`}>Connect</a>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="muted small">No sign-in providers are set up on this site.</p>
        )}
      </Section>
    </>
  );
}
