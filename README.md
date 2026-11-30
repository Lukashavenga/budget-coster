<div align="center">

<a href="https://lukashavenga.github.io/budget-coster/"><img src="docs/hero.png" alt="Coster Budget: the budget table on desktop, with Quick add on a phone" width="100%"></a>

# Coster <i>Budget</i>

**A monthly household budget that reconciles itself with your bank exports, and that the server can't read.**

[![Live demo](https://img.shields.io/badge/Live_demo-try_it_now-6fbf92?style=for-the-badge)](https://lukashavenga.github.io/budget-coster/)

[![Deploy](https://github.com/lukashavenga/budget-coster/actions/workflows/deploy.yml/badge.svg)](https://github.com/lukashavenga/budget-coster/actions/workflows/deploy.yml)
[![Demo](https://github.com/lukashavenga/budget-coster/actions/workflows/pages.yml/badge.svg)](https://github.com/lukashavenga/budget-coster/actions/workflows/pages.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![Cloudflare](https://img.shields.io/badge/Cloudflare-Pages_·_D1-F38020?logo=cloudflare&logoColor=white)
[![License: MIT](https://img.shields.io/badge/License-MIT-8fb8a0)](LICENSE)

[Live demo](https://lukashavenga.github.io/budget-coster/) · [Features](#features) · [Security model](#security-model) · [Architecture](#architecture) · [Run it locally](#run-it-locally) · [Deploy your own](docs/DEPLOY.md)

</div>

---

Coster Budget started as a replacement for a yearly budget spreadsheet. It's a web app for planning each month
**from payday to payday**, logging spends from your phone in a couple of taps, and closing the loop by importing your
bank's CSV export. Rows are matched to budget lines, transfers between your own accounts are set aside, and spends you
already logged by hand aren't counted twice.

Budgets are **encrypted on your device** before they're synced, so the server only ever stores a sealed envelope.

## Try the demo

**[lukashavenga.github.io/budget-coster](https://lukashavenga.github.io/budget-coster/)**. No sign-up, and nothing leaves your browser.

The demo opens on a made-up couple's budget: three finished months of spending, a month in progress, and
**seven bank rows waiting in Review**. Things to try:

1. **Review**: press *Confirm 6 suggested*. The Jumbo row links to the spend logged by hand the day before instead of adding it twice.
2. **Budget**: open a group, click an *actual* amount to see its spends, and open *Spending insights*.
3. **Quick add**: switch to a phone, or narrow the window, and log a coffee.
4. **Groceries**: tweak the weekly shop and see how it compares with the food plan.

Use **Reset demo** in the banner to start over.

## Features

<table>
<tr>
<td width="62%" valign="top">

### Bank reconciliation
<img src="docs/review.gif" alt="Confirming six suggested bank rows in one go, then the budget updating" width="100%">

</td>
<td valign="top">

<br><br>

- Imports **bunq**, **Revolut** and **ING** CSV exports (columns found by name, so most banks work), several files at once
- Rows imported before are skipped; pending and non-EUR rows are left out
- **Transfers between your own accounts** are set aside, not counted as spending
- Each row gets a suggested line, **learned from your past choices** or from common Dutch shops
- A row that matches something you logged by hand (same line, same amount, within 4 days) is **linked, not double-counted**
- Everything can be undone

</td>
</tr>
<tr>
<td valign="top">

### Plan vs actual, payday to payday
<img src="docs/screens/budget.png" alt="Budget page with groups, plan, actual, left and share of salary" width="100%">

</td>
<td valign="top">

<br><br>

- Groups and lines with **plan · actual · left · share of salary**
- Months run from payday to the day before the next one (24 Oct – 23 Nov is *November*)
- Several **income sources**, with planned, received and still to come
- **Shared households**: split a group with a partner, and their share becomes an income source their transfers match to
- One-off costs can be **paid from savings**, kept out of the salary totals
- *Copy to next month* clones the plan; lines can be moved between groups

</td>
</tr>
<tr>
<td valign="top">

### Guidelines and insights
<img src="docs/screens/insights.png" alt="Spending insights panel" width="70%">

</td>
<td valign="top">

<br><br>

- **Vs guidelines**: housing ≤ 35%, saving ≥ 10%, and food, energy and water against
  [Nibud](https://www.nibud.nl/) reference figures sized to your household
- **Spending insights**, ranked by euros a month: lines that ran over, eating-out habits, small repeat buys,
  bank plan fees, and yearly bills that blew one month
- A score for last month: how many lines stayed on plan

</td>
</tr>
</table>

### Quick add on your phone

<table>
<tr>
<td width="30%" align="center"><img src="docs/quick-add.gif" alt="Logging spends with the Quick add keypad" width="100%"></td>
<td width="23%" align="center"><img src="docs/screens/m-budget.png" alt="Budget on a phone" width="100%"></td>
<td width="23%" align="center"><img src="docs/screens/m-review.png" alt="Review on a phone" width="100%"></td>
<td width="23%" align="center"><img src="docs/screens/m-groceries.png" alt="Grocery planner on a phone" width="100%"></td>
</tr>
</table>

On a phone the app opens on **Quick add**: a keypad, your day-to-day lines first, and what's left per day for
the rest of the period. Desktop keyboards work too (digits, Backspace, Enter). It has **haptics**
(the Vibration API on Android, native switch ticks on iOS 18+), springy motion and swipe-between-months, all of which
switch off under the system *reduce motion* setting.

### Grocery planner

<img src="docs/screens/groceries.png" alt="Grocery sandbox: a typical week's shop compared with the budget" width="100%">

A sandbox for a typical week's shop: quantity × price × times per week, or **paste a list**. It's compared with
your food lines and what you've actually spent so far, and only becomes the plan when you press *Use as plan*.

### And also

- **Works offline**: every change is saved in the browser at once and synced when you're back online.
- **Two devices, no silent overwrites**: saves are versioned, so a stale device can't clobber a newer copy.
- **Privacy toggles** blur income or expense figures when someone's looking over your shoulder.
- **JSON export and import**, plus a reminder when you haven't exported a backup in 30 days.
- **Try it without an account**: the budget then lives in that browser only, and can come along when you sign up.

## Security model

```mermaid
sequenceDiagram
    autonumber
    actor You
    participant App as Browser (React app)
    participant API as Pages Functions (/api/data)
    participant DB as D1 (vaults table)

    You->>App: passphrase (never leaves the device)
    App->>App: PBKDF2-SHA256, 600k iterations → AES-GCM-256 key<br/>kept in IndexedDB as a non-extractable key
    App->>App: gzip budget JSON → encrypt with a fresh IV
    App->>API: PUT { envelope, baseVersion }  (session cookie)
    API->>DB: store envelope if baseVersion is current
    DB-->>API: new version (or 409 + newer envelope)
    API-->>App: version
    Note over API,DB: The server stores { kdf params, salt, iv, ciphertext }.<br/>It never sees the passphrase, the key or the budget.
```

- **End-to-end encrypted budgets**: `src/lib/crypto.ts` uses the Web Crypto API only, with no crypto dependencies.
- **Passwordless sign-in** with [Better Auth](https://better-auth.com): one email carrying a link and a 6-digit
  code (10 minutes, 3 tries, stored hashed). Sessions are httpOnly, same-site cookies that page scripts never see.
- **Abuse protection**: Cloudflare Turnstile on "send code", plus rate limits stored in D1 (5 codes per 5 minutes).
- **Fails closed**: if a production secret is missing, sign-in is refused rather than running unprotected.
- **Honest limits**: a forgotten passphrase can't be recovered, so the JSON export is the backup. The server
  still knows your email address, when you save and roughly how big the budget is.

See [SECURITY.md](SECURITY.md) for how to report a vulnerability.

## Architecture

```mermaid
flowchart LR
    subgraph Device["Your device"]
        UI["React 18 SPA<br/>(Vite, TypeScript)"]
        LS[("localStorage<br/>working copy")]
        IDB[("IndexedDB<br/>non-extractable key")]
        UI <--> LS
        UI <--> IDB
    end

    subgraph CF["Cloudflare"]
        Pages["Pages<br/>static app"]
        Fn["Pages Functions<br/>/api/auth · /api/data"]
        D1[("D1 (SQLite)<br/>users · sessions · vaults")]
        TS["Turnstile"]
        Fn <--> D1
    end

    Resend["Resend<br/>sign-in email"]

    UI -- "HTTPS, encrypted envelope" --> Fn
    Pages -. serves .-> UI
    Fn --> Resend
    UI -. bot check .-> TS
    Fn -. verify .-> TS
```

| Layer | Choice |
| --- | --- |
| UI | React 18, TypeScript, Vite; hand-written CSS (glass and fog, Instrument Serif and Geist), no UI framework |
| State | A single reducer (`src/lib/store.tsx`), saved to localStorage at once and synced in the background |
| API | Cloudflare Pages Functions (`functions/`) |
| Auth | Better Auth with the email-OTP and captcha plugins |
| Database | Cloudflare D1 with SQL migrations in `migrations/` |
| CI/CD | GitHub Actions: preview deploy per PR, migrations and production deploy on `main`, demo to GitHub Pages |

The whole client is about 7k lines with **three runtime dependencies** (`react`, `react-dom`, `better-auth`).

## Run it locally

```bash
git clone https://github.com/lukashavenga/budget-coster.git
cd budget-coster
npm install
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run dev` | App on http://localhost:5173, local-only (no API, no sign-in) |
| `npm run dev:demo` | The same, with the demo household and banner |
| `npm run build` | Typecheck and production build into `build/` |
| `npm run build:demo` | Static demo build into `build-demo/` (what GitHub Pages serves) |
| `npm run cf:dev` | App + API + local D1 on http://localhost:8788 (needs `.dev.vars`, see [DEPLOY.md](docs/DEPLOY.md)) |
| `npm run typecheck:functions` | Typecheck the API |

To run your own instance on Cloudflare, see **[docs/DEPLOY.md](docs/DEPLOY.md)**.

## Project structure

```
src/
  pages/        Budget, Quick add, Review, Groceries, Settings, Sign in, Unlock
  components/   shell and sidebar, budget table, side panels, inline editors, pickers
  lib/          store (reducer + sync), crypto, cycle dates, calculations, bank parsing and matching,
                insights, guidelines, haptics, motion, demo data
functions/      Pages Functions: Better Auth (/api/auth/*) and the encrypted data API (/api/data)
migrations/     D1 schema
docs/           deploy guide, screenshots
.dream/         notes from the nightly "Dream Machine" (see below)
```

## How it's built

This is a personal project, built and maintained together with [Claude Code](https://claude.com/claude-code).
Alongside the usual pull requests, a nightly **Dream Machine** routine reviews the app and does some UX research.
It writes its notes, mockups and ranked ideas to [`.dream/`](.dream/), and opens small PRs for the ideas that are
safe to build. Every change still goes through a pull request, a typecheck and a Cloudflare preview deploy.

## License

[MIT](LICENSE)
