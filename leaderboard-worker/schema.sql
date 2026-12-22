-- Word Frog Leaderboard D1 Schema (Daily Classic + Daily Rush)

CREATE TABLE IF NOT EXISTS leaderboard (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL,
  score REAL NOT NULL,
  game_date TEXT NOT NULL,
  uuid TEXT UNIQUE,
  turns INTEGER,
  elapsed_seconds INTEGER,
  hints INTEGER,
  UNIQUE(username, game_date)
);

CREATE INDEX IF NOT EXISTS idx_leaderboard_date_score
  ON leaderboard (game_date, score DESC);

CREATE INDEX IF NOT EXISTS idx_leaderboard_date
  ON leaderboard (game_date);

CREATE TABLE IF NOT EXISTS game_stats (
  stat_key TEXT PRIMARY KEY,
  stat_value INTEGER NOT NULL DEFAULT 0
);

-- Daily Rush Leaderboard (60s arcade blitz on daily synchronized word deck)
CREATE TABLE IF NOT EXISTS rush_leaderboard (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL,
  score INTEGER NOT NULL,
  words_solved INTEGER NOT NULL DEFAULT 0,
  best_streak INTEGER NOT NULL DEFAULT 0,
  guesses INTEGER NOT NULL DEFAULT 0,
  peeks INTEGER NOT NULL DEFAULT 0,
  skips INTEGER NOT NULL DEFAULT 0,
  duration_seconds INTEGER NOT NULL DEFAULT 60,
  game_date TEXT NOT NULL,
  uuid TEXT UNIQUE,
  UNIQUE(username, game_date)
);

CREATE INDEX IF NOT EXISTS idx_rush_leaderboard_date_score
  ON rush_leaderboard (game_date, score DESC, words_solved DESC);

CREATE INDEX IF NOT EXISTS idx_rush_leaderboard_date
  ON rush_leaderboard (game_date);
