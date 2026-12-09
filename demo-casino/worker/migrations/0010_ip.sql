-- Last IP address an account was used from, and IP addresses that may not sign up or log in.
ALTER TABLE users ADD COLUMN last_ip TEXT;
CREATE TABLE blocked_ips (
  ip TEXT PRIMARY KEY,
  note TEXT,
  t INTEGER NOT NULL
);
