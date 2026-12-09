-- One-time result ranges set by the admin (used once, then deleted). Never sent to players.
CREATE TABLE boosts (
  user_id INTEGER NOT NULL,
  game TEXT NOT NULL,
  min100 INTEGER NOT NULL,
  max100 INTEGER NOT NULL,
  PRIMARY KEY (user_id, game)
);
