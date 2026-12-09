-- A running blackjack round (deck and dealer's hidden card stay on the server).
ALTER TABLE users ADD COLUMN bj TEXT;
