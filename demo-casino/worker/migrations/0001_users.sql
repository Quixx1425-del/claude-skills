-- One row per player. Money in integer cents; stats/history/settings as JSON.
CREATE TABLE IF NOT EXISTS users (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT    NOT NULL,
  name_key   TEXT    NOT NULL UNIQUE,
  pass_hash  TEXT    NOT NULL,
  salt       TEXT    NOT NULL,
  created    INTEGER NOT NULL,
  balance    INTEGER NOT NULL CHECK (balance >= 0),
  last_bonus INTEGER NOT NULL,
  stats      TEXT    NOT NULL,
  history    TEXT    NOT NULL,
  settings   TEXT    NOT NULL,
  ver        INTEGER NOT NULL DEFAULT 0,
  sess       INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS users_balance ON users (balance DESC);
