-- Lostopf: one row per day (base prize, tickets sold, the draw) and the tickets.
CREATE TABLE lottery_days (
  day TEXT PRIMARY KEY,
  base INTEGER NOT NULL,
  sold INTEGER NOT NULL DEFAULT 0,
  drawn_at INTEGER,
  winner_id INTEGER,
  winner_name TEXT,
  ticket_no INTEGER,
  prize INTEGER
);
CREATE TABLE lottery_tickets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  day TEXT NOT NULL,
  user_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  t INTEGER NOT NULL
);
CREATE INDEX lottery_tickets_day ON lottery_tickets (day, user_id);
