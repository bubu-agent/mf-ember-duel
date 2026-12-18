// The deck: 40 original cards. Four elements, values 1-9 each, plus four
// Surge cards (value 10, Ember) that sit above the normal range. A value-1
// card is a Mend card: it heals its owner when played, win or lose.
// A card is { id, element, value, surge, mend, name }.
import { ADVANTAGE_BONUS, ELEMENTS } from './config.js';

export function elementByKey(key) {
  return ELEMENTS.find((e) => e.key === key);
}

/** True when element `a` beats element `b` on the cycle. */
export function elementBeats(a, b) {
  return elementByKey(a).beats === b;
}

export function buildDeck() {
  const deck = [];
  let id = 0;
  for (const el of ELEMENTS) {
    for (let value = 1; value <= 9; value += 1) {
      deck.push({
        id: id++,
        element: el.key,
        value,
        surge: false,
        mend: value === 1,
        name: value === 1 ? `Mend ${el.name}` : `${el.name} ${value}`,
      });
    }
  }
  for (let i = 0; i < 4; i += 1) {
    deck.push({ id: id++, element: 'ember', value: 10, surge: true, mend: false, name: 'Surge Ember' });
  }
  return deck;
}

/** Fisher-Yates shuffle driven by the seeded random. */
export function shuffle(deck, random) {
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

/** Effective value of `card` against `foe`, with the advantage bonus applied. */
export function effectiveValue(card, foe) {
  if (!foe) return card.value;
  return card.value + (elementBeats(card.element, foe.element) ? ADVANTAGE_BONUS : 0);
}
