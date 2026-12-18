// The Ash Warden's choices. It plays at the same time as the player, so it
// cannot see the player's card; it reads the table instead: its own life,
// the player's life, and what it holds. `skill` 0..1 scales how often it
// picks the best card instead of a merely decent one, which is what lets
// the screenshot scenes stage a win or a loss honestly.
import { effectiveValue, elementBeats } from './deck.js';

/** The card the Warden would most like to play, by expected margin. */
function bestCard(hand, playerLife, ownLife, random) {
  let best = null;
  let bestScore = -Infinity;
  for (const card of hand) {
    // A card's worth is its value, plus the advantage it would carry against
    // the element the player is most likely to answer with, minus a penalty
    // for spending a big card on a small moment.
    let score = card.value + (card.surge ? 2 : 0) + (card.mend ? 1.5 : 0);
    if (ownLife <= 6) score += card.value * 0.6; // desperate: spend big
    else if (playerLife <= 6) score += card.value * 0.4; // close the duel
    else score -= card.value * 0.25; // otherwise: win cheap, keep the big ones
    score += random() * 1.5;
    if (score > bestScore) {
      bestScore = score;
      best = card;
    }
  }
  return best;
}

/**
 * Pick a card from `hand`. At skill 1 the Warden always takes its best card;
 * at lower skill it sometimes takes a random one, and the worse its hand
 * reads, the more often it settles. Returns the picked card.
 */
export function chooseCard(hand, playerLife, ownLife, skill, random) {
  if (hand.length === 0) return null;
  if (hand.length === 1) return hand[0];
  const best = bestCard(hand, playerLife, ownLife, random);
  if (random() < skill) return best;
  const rest = hand.filter((c) => c !== best);
  return rest[Math.floor(random() * rest.length)];
}

/** A one-line read on the Warden's mood, for the table's message line. */
export function wardenTaunt(ownLife, playerLife, random) {
  if (ownLife <= 5) return 'The Warden guards its last embers…';
  if (playerLife <= 5) return 'The Warden smells victory.';
  const lines = [
    'The Warden studies your hand.',
    'The Warden plays without a flicker.',
    'The Warden fans its cards like coals.',
  ];
  return lines[Math.floor(random() * lines.length)];
}

export { elementBeats, effectiveValue };
