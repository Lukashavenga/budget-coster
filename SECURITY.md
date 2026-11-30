# Security

Coster Budget stores people's household finances, so security reports are very welcome.

## Reporting a vulnerability

Please **don't open a public issue**. Use GitHub's private reporting instead: **Security → Report a vulnerability**
on this repository. Include what you found, how to reproduce it, and what an attacker could do with it. You'll get a
reply as soon as possible, and credit in the fix if you'd like it.

## What's in scope

- The encryption of budgets on the device (`src/lib/crypto.ts`) and anything that could leak a plaintext budget,
  a passphrase or a derived key
- Sign-in and sessions (`functions/_betterAuth.ts`, `functions/_auth.ts`): account takeover, code guessing,
  getting around rate limits or Turnstile
- The data API (`functions/api/data.ts`): reading or overwriting another person's vault
- Cross-site scripting or anything else that runs script in the app's origin

The public demo on GitHub Pages holds only made-up data in your own browser, so issues that affect only the demo
are low priority.

## Design summary

- Budgets are encrypted in the browser with AES-GCM-256, using a key derived from the passphrase with
  PBKDF2-SHA256 (600,000 iterations) and a fresh IV for every save. The server stores only the envelope.
- The key can be remembered on a device as a non-extractable Web Crypto key in IndexedDB.
- Sign-in is by emailed one-time code (6 digits, 10 minutes, 3 attempts, stored hashed), rate limited, and
  protected by Turnstile. Sessions are httpOnly, same-site cookies.
- In production, a missing secret makes sign-in fail closed.
