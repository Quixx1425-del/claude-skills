-- Parties: a host and up to 4 guests; invitations run out after 15 seconds.
CREATE TABLE parties (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  host_id INTEGER NOT NULL,
  created INTEGER NOT NULL,
  game TEXT
);
-- one party per player at a time
CREATE TABLE party_members (
  user_id INTEGER PRIMARY KEY,
  party_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  joined INTEGER NOT NULL
);
CREATE INDEX party_members_party ON party_members (party_id);
CREATE TABLE party_invites (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  party_id INTEGER NOT NULL,
  from_id INTEGER NOT NULL,
  from_name TEXT NOT NULL,
  to_id INTEGER NOT NULL,
  to_name TEXT NOT NULL,
  created INTEGER NOT NULL,
  expires INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
);
CREATE INDEX party_invites_to ON party_invites (to_id, status);
CREATE INDEX party_invites_party ON party_invites (party_id);
