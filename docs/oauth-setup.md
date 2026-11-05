# Google and GitHub sign-in setup

The site shows a "Continue with Google" / "Continue with GitHub" button only when that provider's client ID **and** secret are set. With none set, sign-in works exactly as before (email + password).

Callback URL pattern: `<APP_URL>/api/auth/oauth/<provider>/callback`

| | Local | Production |
|---|---|---|
| Google | `http://localhost:3000/api/auth/oauth/google/callback` | `https://<your-domain>/api/auth/oauth/google/callback` |
| GitHub | `http://localhost:3000/api/auth/oauth/github/callback` | `https://<your-domain>/api/auth/oauth/github/callback` |

`<your-domain>` must match `APP_URL` in Vercel exactly (for example `cortex-club-website.vercel.app`).

## Google

1. Open [Google Cloud Console](https://console.cloud.google.com/) and create (or pick) a project for CORTEX.
2. **APIs & Services → OAuth consent screen** (Google Auth Platform → Branding/Audience):
   - User type: **External**.
   - App name `CORTEX`, support email, and your domain under authorised domains.
   - Scopes: `openid`, `.../auth/userinfo.email`, `.../auth/userinfo.profile`. These are non-sensitive, so no Google review is needed.
   - Publish the app ("In production"). While it is in "Testing", only listed test users can sign in.
3. **APIs & Services → Credentials → Create credentials → OAuth client ID**:
   - Application type: **Web application**.
   - Authorised redirect URIs: add both Google URLs from the table above.
4. Copy the **Client ID** and **Client secret**.

## GitHub

A GitHub OAuth app allows only one callback URL, so make two apps: one for local development and one for production.

1. GitHub → **Settings → Developer settings → OAuth Apps → New OAuth App**. For an organisation-owned app, use the organisation's settings page instead.
2. Fill in:
   - Application name: `CORTEX` (local: `CORTEX (local)`).
   - Homepage URL: your site URL (local: `http://localhost:3000`).
   - Authorization callback URL: the matching GitHub URL from the table.
3. Click **Register application**, then **Generate a new client secret**.
4. Copy the **Client ID** and the secret. GitHub shows the secret only once.

## Where the values go

- **Local:** in `.env`:
  ```
  GOOGLE_CLIENT_ID=...
  GOOGLE_CLIENT_SECRET=...
  GITHUB_CLIENT_ID=...      # from the local GitHub app
  GITHUB_CLIENT_SECRET=...
  ```
  Restart `npm run dev`.
- **Production:** Vercel → Project → **Settings → Environment Variables**:
  - Add the same four names for the **Production** environment, using the production GitHub app's values.
  - Redeploy.

Never commit these values.

## How accounts are matched

- **First sign-in with a provider whose email matches no account:** a new account is created. It is already email-verified and has no password. The user can add a password later in **Settings → Set a password**.
- **Email matches an existing account:** the provider is linked to that account. This only happens when the provider says the email is verified.
  - If the existing account had never verified its email, its password and sessions are cleared. Whoever registered that address may not own it.
- **Providers that report no verified email** (for example a GitHub account with an unverified primary address) are refused, and the user sees a message.
- **Settings → Connected accounts** links or disconnects providers. Disconnecting the last way to sign in is refused until a password is set.
