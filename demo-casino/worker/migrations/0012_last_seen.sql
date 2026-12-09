-- When the player last had the page open or played (for the online status in the leaderboard).
ALTER TABLE users ADD COLUMN last_seen INTEGER;
