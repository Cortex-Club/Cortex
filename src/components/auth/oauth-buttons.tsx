import { GithubLogo, GoogleLogo } from "@phosphor-icons/react/ssr";
import { enabledProviders, type Provider } from "@/lib/oauth";

const LABEL: Record<Provider, string> = { google: "Google", github: "GitHub" };
const ICON = { google: GoogleLogo, github: GithubLogo } as const;

export const OAUTH_ERRORS: Record<string, string> = {
  denied: "Sign-in was cancelled.",
  state: "That sign-in link expired. Please try again.",
  failed: "The provider could not confirm your account. Please try again.",
  unverified: "Your email isn't verified with that provider. Verify it there, or sign up with email below.",
  unverified_account: "Verify your email address before connecting other sign-in methods.",
  taken: "That account is already connected to a different CORTEX account.",
  reauth: "For your security, sign out and sign in again, then connect it within 10 minutes.",
  suspended: "This account has been restricted. Contact the society if you think this is a mistake.",
};

/** "Continue with Google / GitHub". Plain links (not <Link>) so nothing prefetches the API redirect. */
export function OAuthButtons({ next, verb = "Continue" }: { next?: string; verb?: string }) {
  const providers = enabledProviders();
  if (!providers.length) return null;
  const q = next ? `?next=${encodeURIComponent(next)}` : "";
  return (
    <div className="oauth">
      <div className="oauth-buttons">
        {providers.map((p) => {
          const Icon = ICON[p];
          return (
            <a key={p} className="btn oauth-btn" href={`/api/auth/oauth/${p}/start${q}`}>
              <Icon size={18} weight="bold" aria-hidden="true" />
              {verb} with {LABEL[p]}
            </a>
          );
        })}
      </div>
      <p className="oauth-or"><span>or use email</span></p>
    </div>
  );
}
