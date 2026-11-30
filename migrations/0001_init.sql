-- One budget document per person (the signed-in email from Cloudflare Access).
-- `version` increases on every save so two devices can't silently overwrite each other.
CREATE TABLE IF NOT EXISTS budgets (
  owner      TEXT PRIMARY KEY,
  data       TEXT NOT NULL,
  version    INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
