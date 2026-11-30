# Architecture

- Stack: Cloudflare Pages (static app from `build/` + Pages Functions in `functions/` as the API) with D1 (SQLite) and Better Auth email sign-in; production is not on GitHub Pages (that hosts only the demo) and is not local-first only. Evidence: `wrangler.toml`, `docs/DEPLOY.md`, `functions/_betterAuth.ts`.
- Budgets are encrypted in the browser (`src/lib/crypto.ts`) and synced as an envelope the server can't read (`vaults` table); `npm run dev` runs local-only without the API. Evidence: `README.md` (Security model, Run it locally).
- Public demo: `npm run build:demo` (`--mode demo`, `VITE_DEMO=1` from `.env.demo`) is a static, API-free build with a generated made-up household (`src/lib/demoData.ts`, own `localStorage` keys via `storageKey` in `src/lib/env.ts`), published to GitHub Pages by `.github/workflows/pages.yml`. Evidence: `docs/DEPLOY.md` (The public demo).
- README images live in `docs/` (`hero.png`, `social-preview.png`, GIFs, `screens/`); they come from the demo build with `?clean`, which hides the demo banner. Evidence: `src/components/Shell.tsx` (`cleanShot`).
