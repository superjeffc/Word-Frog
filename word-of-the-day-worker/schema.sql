-- Target word pool (indexed 0..N-1 for deterministic O(1) daily word selection,
-- plus (len, len_rank) for O(1) uniform random practice word selection by length)
CREATE TABLE IF NOT EXISTS daily_target_words (
  id INTEGER PRIMARY KEY,
  word TEXT NOT NULL,
  len INTEGER,
  len_rank INTEGER
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_daily_target_words_len_rank
  ON daily_target_words (len, len_rank);

-- Pre-aggregated word counts per length (~15 rows total) for O(1) weighted range sampling
CREATE TABLE IF NOT EXISTS daily_target_word_lengths (
  len INTEGER PRIMARY KEY,
  cnt INTEGER NOT NULL
);

-- Optional per-date overrides (e.g., holiday/themed words without redeploying)
-- Example: INSERT OR REPLACE INTO daily_word_overrides (date, word) VALUES ('2026-12-25', 'FROGGY');
CREATE TABLE IF NOT EXISTS daily_word_overrides (
  date TEXT PRIMARY KEY,
  word TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
