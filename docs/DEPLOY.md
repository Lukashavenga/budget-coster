# Deploying Coster Budget

Coster Budget runs on **Cloudflare Pages**: the React app is served as static files from `build/`, and the
API is a set of **Pages Functions** (`functions/`) backed by a **D1** (SQLite) database. Sign-in emails go
out through [Resend](https://resend.com), and [Turnstile](https://www.cloudflare.com/products/turnstile/)
keeps bots away from "send code".

The public demo is separate: a static build with made-up data on GitHub Pages (see [the end of this page](#the-public-demo)).

## 1. Local development

```bash
npm install
npm run dev          # http://localhost:5173: app only, local-only budget, no sign-in
npm run dev:demo     # the same, with the demo household and banner
npm run cf:dev       # app + API + local D1 on http://localhost:8788
```

For `cf:dev`, do this once:

```bash
cp .dev.vars.example .dev.vars
npx wrangler d1 migrations apply coster-budget --local
```

With `LOCAL_DEV=1` (set in `.dev.vars.example`), sign-in codes and links are printed in the terminal
instead of emailed, and the Turnstile check is skipped. Never set `LOCAL_DEV` in production.

## 2. Cloudflare resources

1. Create a D1 database and put its id in `wrangler.toml` (`database_id`):
   ```bash
   npx wrangler d1 create coster-budget
   ```
2. Create a Pages project called `coster-budget` (or change `name` in `wrangler.toml`).
3. Set these secrets for **both Production and Preview** (Workers & Pages → project → Settings →
   Variables and Secrets, or `npx wrangler pages secret put <NAME> --project-name coster-budget`):

| Secret | What |
| --- | --- |
| `BETTER_AUTH_SECRET` | Random, 32+ characters. Signs session cookies. `openssl rand -base64 32` |
| `RESEND_API_KEY` | Resend API key for the sign-in emails. The sender domain (`EMAIL_FROM` in `wrangler.toml`) must be verified in Resend. |
| `TURNSTILE_SECRET_KEY` | Secret of a Turnstile widget for your domains. |

The Turnstile **site key** is public: put it in `.env.production` as `VITE_TURNSTILE_SITE_KEY=…` (it's built
into the app). Without any of these, production refuses to send codes rather than running unprotected.

## 3. Continuous deployment (GitHub Actions)

`.github/workflows/deploy.yml` does the following:

- **Pull request into `main`**: typecheck and build, then a preview deploy at
  `https://<branch>.coster-budget.pages.dev`. The link is in the workflow run's summary.
- **Push to `main`** (for example a merged PR): typecheck and build, `wrangler d1 migrations apply --remote`, then the
  production deploy.
- **Actions → Deploy → Run workflow**: the same as a push, for the branch you pick.

It needs two repository secrets (Settings → Secrets and variables → Actions):

| Secret | Value |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | API token with **Account · Cloudflare Pages · Edit** and **Account · D1 · Edit** |
| `CLOUDFLARE_ACCOUNT_ID` | Your Cloudflare account id (dashboard URL, or `npx wrangler whoami`) |

Previews use the production D1 database, so accounts made in a preview are real accounts.

Manual fallback: `npm run cf:deploy`. It deploys whatever is in the working tree, so commit first.

## 4. Accounts and data

- Anyone can sign up. Logins run on [Better Auth](https://better-auth.com) inside the Pages Functions
  (`functions/_betterAuth.ts`, routes under `/api/auth/*`), with accounts in the same D1 database.
- Sign-in is one email with a **Sign in** button and a 6-digit code (10 minutes, 3 tries, stored hashed).
  There are no passwords. Sessions are httpOnly cookies.
- Each account has one encrypted budget (the `vaults` table). Deleting the account deletes it.
- Budgets from before sign-up existed (the `budgets` table: plaintext, keyed by email) are offered once to whoever signs
  in with that email. They download a backup and choose a passphrase, and the plaintext row is deleted on their first
  encrypted save.

## The public demo

`.github/workflows/pages.yml` builds `npm run build:demo` on every push to `main` and publishes `build-demo/` to
GitHub Pages. It only runs in a public repository; in a private copy the job is skipped. The demo build (`VITE_DEMO=1`, see `.env.demo` and `src/lib/env.ts`):

- never calls the API, and skips sign-in;
- starts from a generated, made-up household (`src/lib/demoData.ts`) dated relative to today;
- keeps its copy under its own `localStorage` key, and shows a banner with **Reset demo**;
- uses relative asset paths, so it works from any sub-path.

One-time setup: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
