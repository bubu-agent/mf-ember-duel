// The duel's rules and state, with no drawing and no browser in it.
// A duel is a sequence of tricks. Each trick both sides play one card at
// the same time; the higher effective value wins, the loser loses life
// equal to the margin (at least 1), and a tie deals nothing. Value-1 Mend
// cards heal their owner by 3 when played. Hands are redealt when empty.
// step() advances one fixed step and returns what happened as bit flags.
import { ADVANTAGE_BONUS, HAND_SIZE, MEND_HEAL, MIN_DAMAGE, SHOW_DURATION, START_LIFE, STEP } from './config.js';
import { buildDeck, effectiveValue, elementBeats, shuffle } from './deck.js';

export const EVENT_TRICK = 1;
export const EVENT_WIN = 2;
export const EVENT_LOSE = 4;
export const EVENT_MEND = 8;
export const EVENT_FLIP = 16;

export const PHASE_DEAL = 'deal';
export const PHASE_AWAIT = 'await';
export const PHASE_REVEAL = 'reveal';
export const PHASE_SHOW = 'show';
export const PHASE_OVER = 'over';

export function createDuel(random, wardenSkill = 0.75) {
  const state = {
    phase: PHASE_DEAL,
    deck: [],
    playerHand: [],
    aiHand: [],
    playerPlayed: null,
    aiPlayed: null,
    aiRevealed: false,
    playerLife: START_LIFE,
    aiLife: START_LIFE,
    round: 1,
    trick: 0,
    tricksWon: 0,
    tricksLost: 0,
    ties: 0,
    message: 'Welcome to Ember Duel.',
    lastMargin: 0,
    lastWinner: null,
    phaseTime: 0,
    over: false,
    playerWon: false,
  };

  function deal() {
    state.deck = shuffle(buildDeck(), random);
    state.playerHand = state.deck.splice(0, HAND_SIZE);
    state.aiHand = state.deck.splice(0, HAND_SIZE);
    state.playerPlayed = null;
    state.aiPlayed = null;
    state.aiRevealed = false;
    state.phase = PHASE_AWAIT;
    state.phaseTime = 0;
    state.message = `Round ${state.round} — play a card.`;
  }

  function reset() {
    state.playerLife = START_LIFE;
    state.aiLife = START_LIFE;
    state.round = 1;
    state.trick = 0;
    state.tricksWon = 0;
    state.tricksLost = 0;
    state.ties = 0;
    state.over = false;
    state.playerWon = false;
    state.lastMargin = 0;
    state.lastWinner = null;
    deal();
  }

  /** The player plays the card at `index` in their hand. Returns false if the table is not waiting. */
  function playCard(index, aiCard) {
    if (state.phase !== PHASE_AWAIT || state.over) return false;
    if (index < 0 || index >= state.playerHand.length) return false;
    const card = state.playerHand.splice(index, 1)[0];
    let ai;
    if (aiCard) {
      const aiIndex = state.aiHand.indexOf(aiCard);
      ai = aiIndex >= 0 ? state.aiHand.splice(aiIndex, 1)[0] : state.aiHand.splice(0, 1)[0];
    } else {
      ai = state.aiHand.splice(Math.floor(random() * state.aiHand.length), 1)[0];
    }
    state.playerPlayed = card;
    state.aiPlayed = ai;
    state.aiRevealed = false;
    state.phase = PHASE_REVEAL;
    state.phaseTime = 0;
    state.message = 'The cards hit the table…';
    return true;
  }

  /** Resolve the trick on the table. Called once the reveal pause ends. */
  function resolveTrick() {
    const p = state.playerPlayed;
    const a = state.aiPlayed;
    let events = 0;
    state.aiRevealed = true;
    const pv = effectiveValue(p, a);
    const av = effectiveValue(a, p);
    const pAdv = elementBeats(p.element, a.element);
    const aAdv = elementBeats(a.element, p.element);
    if (p.mend) {
      state.playerLife = Math.min(START_LIFE, state.playerLife + MEND_HEAL);
      events |= EVENT_MEND;
    }
    if (a.mend) {
      state.aiLife = Math.min(START_LIFE, state.aiLife + MEND_HEAL);
      events |= EVENT_MEND;
    }
    if (pv > av) {
      const margin = Math.max(MIN_DAMAGE, pv - av);
      state.aiLife -= margin;
      state.tricksWon += 1;
      state.lastMargin = margin;
      state.lastWinner = 'player';
      state.message = pAdv
        ? `${p.name} beats ${a.name} — advantage +${ADVANTAGE_BONUS}! You deal ${margin}.`
        : `${p.name} tops ${a.name}. You deal ${margin}.`;
    } else if (av > pv) {
      const margin = Math.max(MIN_DAMAGE, av - pv);
      state.playerLife -= margin;
      state.tricksLost += 1;
      state.lastMargin = margin;
      state.lastWinner = 'ai';
      state.message = aAdv
        ? `${a.name} beats ${p.name} — advantage +${ADVANTAGE_BONUS}! You take ${margin}.`
        : `${a.name} tops ${p.name}. You take ${margin}.`;
    } else {
      state.ties += 1;
      state.lastMargin = 0;
      state.lastWinner = 'tie';
      state.message = `A dead tie at ${pv} — no damage, both draw heart.`;
    }
    state.trick += 1;
    events |= EVENT_TRICK;
    if (state.playerLife <= 0 || state.aiLife <= 0) {
      state.over = true;
      state.playerWon = state.aiLife <= 0 && state.playerLife > 0;
      events |= state.playerWon ? EVENT_WIN : EVENT_LOSE;
      state.message = state.playerWon
        ? 'The Warden\'s last ember goes out. You win the duel!'
        : 'Your embers scatter. The Warden wins the duel.';
    }
    // The cards stay on the table for the showdown beat (PHASE_SHOW) so the
    // winner's glow, the damage number and the shake are visible before the
    // table is cleared. Nothing below changes the outcome.
    state.phase = PHASE_SHOW;
    state.phaseTime = 0;
    return events;
  }

  /**
   * One fixed step. The reveal pause is timed here: the Warden's card flips
   * face-up halfway through, the trick resolves at the end, and the table
   * is cleared after the showdown beat.
   */
  function step(dt) {
    state.phaseTime += dt;
    if (state.phase === PHASE_REVEAL) {
      if (state.phaseTime >= 0.55 && !state.aiRevealed) {
        state.aiRevealed = true;
        return EVENT_FLIP;
      }
      if (state.phaseTime >= 1.5) {
        return resolveTrick();
      }
      return 0;
    }
    if (state.phase === PHASE_SHOW && state.phaseTime >= SHOW_DURATION) {
      state.playerPlayed = null;
      state.aiPlayed = null;
      state.aiRevealed = false;
      state.phaseTime = 0;
      if (state.over) {
        state.phase = PHASE_OVER;
        return 0;
      }
      if (state.playerHand.length === 0) {
        state.round += 1;
        deal();
        state.message = `Round ${state.round} — fresh hands. ${state.message}`;
      } else {
        state.phase = PHASE_AWAIT;
      }
      return 0;
    }
    return 0;
  }

  reset();
  return { state, reset, deal, playCard, step, wardenSkill };
}

export { STEP };
