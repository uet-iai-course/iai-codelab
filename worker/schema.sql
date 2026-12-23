CREATE TABLE IF NOT EXISTS users (
  email TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  picture TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  last_login TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS submissions (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  problem_id TEXT NOT NULL,
  language TEXT NOT NULL,
  mode TEXT NOT NULL,
  verdict TEXT NOT NULL,
  message TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  finished_at TEXT,
  public_report TEXT,
  compile_log TEXT,
  source TEXT,
  score INTEGER,
  run_ms INTEGER,
  compile_ms INTEGER,
  memory_bytes INTEGER,
  passed_cases INTEGER,
  total_cases INTEGER,
  case_scope TEXT,
  keystrokes INTEGER,
  unfocus INTEGER
);

CREATE INDEX IF NOT EXISTS submissions_email_created ON submissions (email, created_at);
CREATE INDEX IF NOT EXISTS submissions_mode_finished ON submissions (mode, finished_at);

CREATE TABLE IF NOT EXISTS solves (
  email TEXT NOT NULL,
  problem_id TEXT NOT NULL,
  points INTEGER NOT NULL DEFAULT 0,
  attempts INTEGER NOT NULL DEFAULT 0,
  solved_at TEXT,
  score INTEGER,
  best_verdict TEXT,
  run_ms INTEGER,
  memory_bytes INTEGER,
  updated_at TEXT,
  code TEXT,
  keystrokes INTEGER,
  unfocus INTEGER,
  fails INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (email, problem_id)
);

CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
