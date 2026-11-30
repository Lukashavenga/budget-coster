# Dream Machine: waking up

Waking up presents the night to the user in the Dream Journal and opens the pull requests. On Sundays, or when a memory file is over its limit, it also cleans memory. Read `.dream/config.md` first.

## 1. Clean memory (Sundays, or a file over its limit)
1. Promote into real memory, one or two lines each in the right child doc: candidates seen on 3 or more nights that still match the code, and items the user approved in the journal.
2. Expire dream notes and candidates older than 14 days that were not promoted; add one line per expired candidate to `.dream/log.md`.
3. Merge duplicates, remove facts the code no longer supports, move detail out of the root agent file into child docs.
4. Keep the root agent file an index (one line per child doc). Split any child doc over its limit by topic, moving text without rewriting it.
Commit all of this to `dream/<tonight>`.

## 2. Write the night's notes
Write `.dream/notes/<tonight>/waking-up.md` (what was promoted, expired, merged or split, and how each phase went) and commit it to `dream/<tonight>`. Nothing is committed to that branch after the next step.

## 3. Open the pull requests
- Run the check command on each branch.
- `dream/<tonight>`: push it and open a PR titled "Dream <tonight>" whose body lists each fix in one line, then start auto-merge the way the config says. Open PRs through the REST API (`gh api repos/<owner>/<repo>/pulls -f title=... -f head=... -f base=... -f body=...`); `gh pr create` fails here.
- `dream/<tonight>-proposals`, only if it has commits: push it and open a PR titled "Dream <tonight>: proposals", one section per proposal (title, why, how to test). Do not ask for auto-merge.

## 4. Write the Dream Journal entry
Upload each screenshot in `shots/` that an item uses: with the `Artifact` tool, publish with the journal's `url`, `asset: true` and the file (use the result's `/_blob/<id>` path as `src`). If that tool is missing, use `data:image/jpeg;base64,...` from a file of at most 150 KB instead, and leave out larger ones.

Then write one document with the artifact database tool on the Dream Journal (URL in the config): collection `nights`, document id `<tonight>-<journal key>`, operation `set`:

```json
{
  "date": "YYYY-MM-DD",
  "repo": "<journal key>",
  "repoName": "<display name>",
  "story": "Two to four plain sentences: what the night found and why it matters, like a short journal entry. No headings, no lists.",
  "phases": [{"kind": "deep|rem|wake", "label": "Deep sleep 1", "start": "ISO", "end": "ISO"}],
  "applied": [{"title": "One line, what changed", "commit": "abc1234"}],
  "autoMerge": {"number": 0, "url": "https://github.com/...", "state": "open|merged|failed"},
  "morningPr": {"number": 0, "url": "https://github.com/..."},
  "items": [{
    "id": "i1",
    "kind": "pr|idea|you",
    "title": "...", "why": "...", "impact": 3, "effort": 2,
    "research": [{"name": "Product or source", "url": "https://...", "how": "One line on what they do"}],
    "diagram": "flowchart TD\n  A --> B",
    "shots": [{"src": "/_blob/<id> or data:image/jpeg;base64,...", "caption": "Before: ..."}],
    "proposal": "Two or three lines",
    "evidence": ["`path/file.ts:42`, commit abc1234", {"label": "Source", "url": "https://..."}],
    "pr": {"number": 0, "url": "https://github.com/..."}
  }],
  "notesUrl": "https://github.com/<owner>/<repo>/tree/main/.dream/notes/<tonight>"
}
```

Leave out `morningPr` and an item's `pr` when there is none. Keep the whole document under 900 KB: drop the largest inline screenshots first. Keep the item ids stable (`i1`, `i2`, `i3`): decisions are keyed on them.

## 5. Close the loop
For each decision handled tonight, `update` its document in `decisions` with `handledAt` (ISO) and `handledIn` (the PR URL, or "steps in journal").
