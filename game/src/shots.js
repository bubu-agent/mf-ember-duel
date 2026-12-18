// The screenshot scenes behind ?shot=start|play|win|loss. Each one plays the
// real rules forward from a fresh duel for a fixed number of tricks, steered
// by an autopilot, so the frame is what a real game looks like and the same
// seed always gives the same frame. The win pilot plays well and the Warden
// plays badly; the loss pilot plays badly and the Warden plays well.
import { FIELD, STEP } from './config.js';
import { chooseCard } from './ai.js';
import { EVENT_LOSE, EVENT_WIN, PHASE_AWAIT, PHASE_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, TABLE_SLOTS, aiHandLayout, heartPos, playerHandLayout } from './render.js';

const START_TRICKS = 0;
const PLAY_TRICKS = 3;
const MAX_TRICKS = 400;

/**
 * The autopilot's card. It reads the Warden's hand (an autopilot may — the
 * human player cannot) and picks by win probability against a random card
 * from it: the cheapest card that wins most often when `good` is true, the
 * card that loses most often when false. Ties break toward saving strength
 * when good, spending it when bad.
 */
import { effectiveValue } from './deck.js';

function pilotCard(hand, foeHand, good, random) {
  let pick = hand[0];
  let pickKey = -Infinity;
  for (const card of hand) {
    let wins = 0;
    for (const foe of foeHand) {
      if (effectiveValue(card, foe) > effectiveValue(foe, card)) wins += 1;
    }
    const winProb = foeHand.length === 0 ? 0.5 : wins / foeHand.length;
    const key = good
      ? winProb * 100 - card.value - (card.surge ? 2 : 0) + random() * 0.5
      : (1 - winProb) * 100 + card.value + random() * 0.5;
    if (key > pickKey) {
      pickKey = key;
      pick = card;
    }
  }
  return pick;
}

/** Play `tricks` tricks of the duel with the given pilot and Warden skill. */
function playTricks(duel, tricks, pilotGood, wardenSkill, random) {
  const state = duel.state;
  let played = 0;
  let guard = 0;
  while (played < tricks && guard < MAX_TRICKS && !state.over) {
    guard += 1;
    if (state.phase === PHASE_AWAIT && state.playerHand.length > 0) {
      const card = pilotCard(state.playerHand, state.aiHand, pilotGood, random);
      const aiCard = chooseCard(state.aiHand, state.playerLife, state.aiLife, wardenSkill, random);
      duel.playCard(state.playerHand.indexOf(card), aiCard);
    }
    // Fast-forward the reveal pause + fate beat in fixed steps.
    // Reveal is 1.5 s (90 steps) and the fate beat 2.2 s (132 steps).
    for (let i = 0; i < 240 && state.phase !== PHASE_AWAIT && !state.over; i += 1) {
      duel.step(STEP);
    }
    if (state.phase === PHASE_AWAIT || state.over) played += 1;
  }
}

/**
 * Set `duel` to the named scene and return the screen to draw over it.
 * `anim` is used to freeze the played cards mid-table for the play shot.
 */
export function stageShot(name, duel, anim, random) {
  const state = duel.state;
  duel.reset();
  if (name !== 'play' && name !== 'win' && name !== 'loss') {
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    playTricks(duel, PLAY_TRICKS, true, 0.75, random);
    // Leave one trick on the table, MID-BURN, so the shot shows the burn
    // itself: the loser's paper half-eaten by fire, the winner's ember
    // mid-flight to the heart row.
    if (state.phase === PHASE_AWAIT && state.playerHand.length > 0) {
      const card = pilotCard(state.playerHand, state.aiHand, true, random);
      const aiCard = chooseCard(state.aiHand, state.playerLife, state.aiLife, 0.75, random);
      const from = playerHandLayout(state.playerHand.length)[state.playerHand.indexOf(card)];
      const aiFrom = aiHandLayout(state.aiHand.length)[state.aiHand.indexOf(aiCard)];
      duel.playCard(state.playerHand.indexOf(card), aiCard);
      state.aiRevealed = true;
      anim.slide('played-player', { x: from.x, y: from.y, angle: 0 }, { x: TABLE_SLOTS.player.x, y: TABLE_SLOTS.player.y, angle: 0 }, 0.01);
      anim.slide('played-ai', { x: aiFrom.x, y: aiFrom.y, angle: 0 }, { x: TABLE_SLOTS.ai.x, y: TABLE_SLOTS.ai.y, angle: 0 }, 0.01);
      anim.step(0.01);
      // Resolve the trick for real, then freeze the fate half-way.
      while (state.phase === 'reveal') duel.step(STEP);
      const winner = state.lastWinner;
      if (winner === 'player' || winner === 'ai') {
        const loserSide = winner === 'player' ? 'ai' : 'player';
        const loserSlot = winner === 'player' ? TABLE_SLOTS.ai : TABLE_SLOTS.player;
        const winnerSlot = winner === 'player' ? TABLE_SLOTS.player : TABLE_SLOTS.ai;
        const winnerEl = winner === 'player' ? state.playerPlayed.element : state.aiPlayed.element;
        const loserEl = winner === 'player' ? state.aiPlayed.element : state.playerPlayed.element;
        anim.flare();
        // v5: the staged trick plays the real element fate, not the old burn.
        anim.startFate(winnerEl, loserEl, winner, loserSide,
          { x: winnerSlot.x + 55, y: winnerSlot.y + 77 },
          { x: loserSlot.x + 55, y: loserSlot.y + 77 });
        const heartIndex = Math.max(0, Math.min(19, loserSide === 'ai' ? state.aiLife : state.playerLife));
        const hp = heartPos(loserSide, heartIndex);
        anim.emberFlight(
          winnerSlot.x + 55, winnerSlot.y + 77, hp.x, hp.y,
          () => { anim.setBurntHeart(loserSide, heartIndex); },
        );
        anim.floatText(640, 460, `-${state.lastMargin}`, winner === 'player' ? '#f2c94c' : '#e5534b', 1.4);
        // Fate part-way (0.9 s of the 2.0 s fate) + the ember mid-flight.
        anim.step(0.9);
      } else {
        anim.startBurn('both', 'ember', [
          { x: TABLE_SLOTS.player.x + 55, y: TABLE_SLOTS.player.y + 77 },
          { x: TABLE_SLOTS.ai.x + 55, y: TABLE_SLOTS.ai.y + 77 },
        ]);
        anim.floatText(640, 460, 'TIE', '#a8b3a0', 1.1);
        anim.step(0.45);
      }
    }
    return { screen: SCREEN_PLAY, best: state.tricksWon };
  }
  // Win: good pilot, Warden at its worst. Loss: bad pilot, Warden at its best.
  // Both are real duels under the real rules — the play is just lopsided,
  // which is what stages each end screen honestly. A shuffle can still hand
  // one side a stacked hand, so the scene replays fresh duels (from the same
  // seeded stream, so the frame is repeatable) until the wanted side wins.
  const good = name === 'win';
  const pickWarden = (hand) => {
    let pick = hand[0];
    for (const card of hand) {
      const score = card.value + (card.surge ? 3 : 0);
      if ((good && score < pick.value + (pick.surge ? 3 : 0)) || (!good && score > pick.value + (pick.surge ? 3 : 0))) pick = card;
    }
    return pick;
  };
  function playOneDuel() {
    duel.reset();
    let guard = 0;
    while (!state.over && guard < MAX_TRICKS) {
      guard += 1;
      if (state.phase === PHASE_AWAIT && state.playerHand.length > 0) {
        const card = pilotCard(state.playerHand, state.aiHand, good, random);
        const aiCard = pickWarden(state.aiHand);
        duel.playCard(state.playerHand.indexOf(card), aiCard);
      }
      for (let i = 0; i < 240 && state.phase !== PHASE_AWAIT && !state.over; i += 1) {
        duel.step(STEP);
      }
      if (state.phase === PHASE_OVER) break;
    }
    return state.playerWon === good;
  }
  let attempts = 0;
  while (attempts < 40 && !playOneDuel()) attempts += 1;
  return { screen: SCREEN_OVER, best: state.tricksWon };
}

export { EVENT_WIN, EVENT_LOSE, PHASE_OVER, FIELD };
