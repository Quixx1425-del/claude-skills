// Blackjack rules, shared by the server (which deals and books) and the page
// (which only shows what the server sends).
//   6 decks, shuffled fresh for every round · dealer stands on all 17s ·
//   dealer peeks for blackjack with an ace or ten up · blackjack pays 3:2 ·
//   double on any first two cards (also after a split) · split once ·
//   split aces get one card each · no insurance, no surrender.
// Cards are numbers 0–311: rank = c % 13 (0 = A, 1–9 = 2–10, 10 J, 11 Q, 12 K),
// suit = Math.floor(c / 13) % 4 (0 ♠, 1 ♥, 2 ♦, 3 ♣).

export const BJ_DECKS = 6;
export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const SUITS = ['♠', '♥', '♦', '♣'];

export const rankOf = (c) => c % 13;
export const suitOf = (c) => Math.floor(c / 13) % 4;
export const cardValue = (c) => { const r = rankOf(c); return r === 0 ? 11 : r >= 9 ? 10 : r + 1; };
export const cardName = (c) => RANKS[rankOf(c)] + SUITS[suitOf(c)];

// Best total of a hand: aces count 11 as long as that doesn't bust.
export function handTotal(cards) {
  let total = 0, aces = 0;
  for (const c of cards) { total += cardValue(c); if (rankOf(c) === 0) aces++; }
  while (total > 21 && aces) { total -= 10; aces--; }
  return { total, soft: aces > 0 };
}
export const isBlackjack = (cards) => cards.length === 2 && handTotal(cards).total === 21;

// A fresh shoe, shuffled with the given random integer function randInt(n) → 0…n−1.
export function newShoe(randInt) {
  const shoe = Array.from({ length: 52 * BJ_DECKS }, (_, i) => i);
  for (let i = shoe.length - 1; i > 0; i--) { const j = randInt(i + 1); [shoe[i], shoe[j]] = [shoe[j], shoe[i]]; }
  return shoe;
}

const newHand = (cards, bet, fromSplit = false) => ({ cards, bet, done: false, doubled: false, split: fromSplit, result: null, pay: 0 });

// Deals a round. Returns the state; state.over is true when it ended at once
// (a blackjack on either side).
export function startRound(shoe, bet) {
  const deck = shoe.slice();
  const p1 = deck.pop(), d1 = deck.pop(), p2 = deck.pop(), d2 = deck.pop();
  const s = { deck, dealer: [d1, d2], hands: [newHand([p1, p2], bet)], active: 0, over: false };
  const up = cardValue(d1);
  const dealerBJ = isBlackjack(s.dealer);
  const playerBJ = isBlackjack(s.hands[0].cards);
  // the dealer looks under an ace or a ten; with a blackjack the round ends right away
  if ((up === 11 || up === 10) && dealerBJ) return settle(s);
  if (playerBJ) return settle(s);
  return s;
}

const hand = (s) => s.hands[s.active];
export const canHit = (s) => !s.over && !!hand(s) && !hand(s).done;
export const canDouble = (s) => canHit(s) && hand(s).cards.length === 2;
export function canSplit(s) {
  if (!canHit(s) || s.hands.length > 1) return false;
  const [a, b] = hand(s).cards;
  return hand(s).cards.length === 2 && cardValue(a) === cardValue(b);
}
// Money the player has to add for an action (double and split cost the hand's bet again).
export const extraCost = (s, act) => (act === 'double' || act === 'split' ? hand(s).bet : 0);

function next(s) {
  while (s.active < s.hands.length && s.hands[s.active].done) s.active++;
  if (s.active >= s.hands.length) settle(s);
  return s;
}
function checkHand(h) {
  const t = handTotal(h.cards).total;
  if (t >= 21) h.done = true;   // bust, or 21: nothing more to do
}

// Plays one action on the active hand: 'hit', 'stand', 'double' or 'split'.
export function act(s, action) {
  const h = hand(s);
  if (action === 'hit' && canHit(s)) { h.cards.push(s.deck.pop()); checkHand(h); return next(s); }
  if (action === 'stand' && canHit(s)) { h.done = true; return next(s); }
  if (action === 'double' && canDouble(s)) { h.bet *= 2; h.doubled = true; h.cards.push(s.deck.pop()); h.done = true; return next(s); }
  if (action === 'split' && canSplit(s)) {
    const [a, b] = h.cards;
    const aces = rankOf(a) === 0;
    s.hands = [newHand([a, s.deck.pop()], h.bet, true), newHand([b, s.deck.pop()], h.bet, true)];
    for (const x of s.hands) { if (aces) x.done = true; else checkHand(x); }
    s.active = 0;
    return next(s);
  }
  throw new Error('not allowed');
}

// Dealer plays (if any hand is still in the game) and every hand is paid.
export function settle(s) {
  s.over = true;
  s.active = s.hands.length;
  const dealerBJ = isBlackjack(s.dealer);
  const live = s.hands.some((h) => handTotal(h.cards).total <= 21) && !(s.hands.length === 1 && isBlackjack(s.hands[0].cards));
  if (live && !dealerBJ) while (handTotal(s.dealer).total < 17) s.dealer.push(s.deck.pop());
  const d = handTotal(s.dealer).total;
  for (const h of s.hands) {
    const t = handTotal(h.cards).total;
    const bj = !h.split && isBlackjack(h.cards);
    if (bj && dealerBJ) { h.result = 'push'; h.pay = h.bet; }
    else if (bj) { h.result = 'blackjack'; h.pay = h.bet + Math.floor((h.bet * 3) / 2); }
    else if (dealerBJ) { h.result = 'lose'; h.pay = 0; }
    else if (t > 21) { h.result = 'bust'; h.pay = 0; }
    else if (d > 21 || t > d) { h.result = 'win'; h.pay = h.bet * 2; }
    else if (t === d) { h.result = 'push'; h.pay = h.bet; }
    else { h.result = 'lose'; h.pay = 0; }
  }
  return s;
}

export const totalBet = (s) => s.hands.reduce((a, h) => a + h.bet, 0);
export const totalPay = (s) => s.hands.reduce((a, h) => a + h.pay, 0);

// What the player may see: no deck, and the dealer's second card stays hidden
// while the round is running.
export function publicState(s) {
  if (!s) return null;
  return {
    id: s.id, t: s.t, over: s.over, active: s.active,
    dealer: s.over ? s.dealer : [s.dealer[0], null],
    hands: s.hands.map(({ cards, bet, done, doubled, split, result, pay }) => ({ cards, bet, done, doubled, split, result, pay })),
    can: s.over ? {} : { hit: canHit(s), stand: canHit(s), double: canDouble(s), split: canSplit(s) },
  };
}

// Short text of how a hand ended.
export const RESULT_LABEL = { blackjack: 'Blackjack!', win: 'Gewonnen', push: 'Unentschieden', lose: 'Verloren', bust: 'Überkauft' };
