-- Target word pool (indexed 0..N-1 for deterministic O(1) daily word selection)
CREATE TABLE IF NOT EXISTS daily_target_words (
  id INTEGER PRIMARY KEY,
  word TEXT NOT NULL
);

-- Optional per-date overrides (e.g., holiday/themed words without redeploying)
-- Example: INSERT OR REPLACE INTO daily_word_overrides (date, word) VALUES ('2026-12-25', 'FROGGY');
CREATE TABLE IF NOT EXISTS daily_word_overrides (
  date TEXT PRIMARY KEY,
  word TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
