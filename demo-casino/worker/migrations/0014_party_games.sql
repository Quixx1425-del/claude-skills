-- Party games (first: live crash). Everyone pays the same stake into the pot.
CREATE TABLE party_games (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  party_id INTEGER NOT NULL,
  game TEXT NOT NULL,
  stake INTEGER NOT NULL,
  status TEXT NOT NULL,          -- join, run, done, cancelled
  created INTEGER NOT NULL,
  join_until INTEGER NOT NULL,
  t0 INTEGER,
  c100 INTEGER,                  -- crash point, secret until the round is over
  result TEXT                    -- JSON once settled
);
CREATE INDEX party_games_party ON party_games (party_id, id);
CREATE TABLE party_game_players (
  game_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  cash100 INTEGER,
  PRIMARY KEY (game_id, user_id)
);
