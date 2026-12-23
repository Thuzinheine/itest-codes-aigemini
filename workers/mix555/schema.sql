-- Cloudflare D1 (SQLite) schema for 555mix opening odds & move history tracker.
-- Run with:
--   npx wrangler d1 execute mix555-odds --remote --file=./schema.sql

CREATE TABLE IF NOT EXISTS mix555_slates (
  collection_id INTEGER PRIMARY KEY,
  slate_date TEXT NOT NULL DEFAULT '',
  first_seen_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  match_count INTEGER NOT NULL DEFAULT 0,
  last_payload_json TEXT NOT NULL DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS mix555_matches (
  collection_id INTEGER NOT NULL,
  mix555_id INTEGER NOT NULL,
  home_team TEXT NOT NULL DEFAULT '',
  away_team TEXT NOT NULL DEFAULT '',
  league TEXT NOT NULL DEFAULT '',
  start_time TEXT NOT NULL DEFAULT '',
  opening_body TEXT NOT NULL DEFAULT '',
  opening_goal TEXT NOT NULL DEFAULT '',
  opening_home_upper INTEGER NOT NULL DEFAULT 1,
  opening_at INTEGER NOT NULL,
  last_body TEXT NOT NULL DEFAULT '',
  last_goal TEXT NOT NULL DEFAULT '',
  last_home_upper INTEGER NOT NULL DEFAULT 1,
  last_updated_at INTEGER NOT NULL,
  change_count INTEGER NOT NULL DEFAULT 0,
  raw_json TEXT NOT NULL DEFAULT '{}',
  PRIMARY KEY (collection_id, mix555_id)
);

CREATE INDEX IF NOT EXISTS idx_mix555_matches_collection
  ON mix555_matches (collection_id, start_time);

CREATE TABLE IF NOT EXISTS mix555_changes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  collection_id INTEGER NOT NULL,
  mix555_id INTEGER NOT NULL,
  at_ms INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('body', 'goal', 'side')),
  from_val TEXT NOT NULL DEFAULT '',
  to_val TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_mix555_changes_lookup
  ON mix555_changes (collection_id, mix555_id, at_ms DESC, id DESC);

CREATE TABLE IF NOT EXISTS mix555_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
