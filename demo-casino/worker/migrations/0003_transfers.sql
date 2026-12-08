-- Money sent between players. Names are stored as they were at the time.
CREATE TABLE transfers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  from_id INTEGER NOT NULL,
  to_id INTEGER NOT NULL,
  from_name TEXT NOT NULL,
  to_name TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount > 0),
  t INTEGER NOT NULL,
  seen INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX transfers_to ON transfers (to_id, seen);
CREATE INDEX transfers_from ON transfers (from_id, t);
