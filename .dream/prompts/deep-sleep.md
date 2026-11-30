# Dream Machine: deep sleep, round {round}

Deep sleep is the functional part of the night: fix, test and build. Keep it precise and small. Read `.dream/config.md` first.

## Round 1: consolidate
- Read the commits since the last journal entry (or 24 hours), the parts of the root agent file and child docs they touch (search, don't read end to end), `.dream/candidates.md` and `.dream/notes/<tonight>/decisions.md`.
- For each meaningful change, write a one or two line note: what changed, why it matters, the commit hash.
- Compare real memory with the code. Fix facts that are plainly wrong; note anything less certain.
- Update candidates: a learning already listed gets its nights-seen count raised; a new one is added with today as first-seen.
- Make every auto-merge tier fix on `dream/<tonight>`, one commit each: "dream: <what>". Garbled text counts even when it spans many lines, as long as the fix is mechanical.
- Write `deep-sleep-1.md`: Notes, Memory issues, Fixes applied (with hashes), Fixes skipped (with reason).

## Round 2: test the dreams
- Read `rem-1.md`. For each idea, check it against the code: is the problem real, where exactly does it live (file and line), what would change, what could break. Mark each one confirmed, partly true, or wrong, with the evidence.
- Capture the current app where the ideas touch the UI: run it as the config says, and take phone-width screenshots (390x844) of the screens involved with Playwright (pre-installed: `require('playwright')`, `chromium.launch()`). Save them under `.dream/notes/<tonight>/shots/` as JPEG, quality 70, at most 150 KB each. If the app can't run, say why in one line.
- Write `deep-sleep-2.md`.

## Round 3: build
- Read `rem-2.md` and `decisions.md`.
- On `dream/<tonight>-proposals`, build what can be built well tonight, one commit per proposal, running the check command after each: first the items the user approved in the journal, then the strongest reimagined idea from REM 2 if it is small enough to review in one sitting.
- Drop a proposal that fails the check command or grows past what one person can review over coffee; note why.
- For approved items that can't be code (dashboard settings, never-touch paths, data), write the exact steps instead.
- Write `deep-sleep-3.md`: what was built (commit hashes), what was dropped and why, and steps for anything that isn't code.

## Don't
Refactor for taste, restructure docs (that is waking up's job), or write long summaries.
