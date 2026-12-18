// Boot and the one loop: input is read every frame, the duel advances in
// fixed 1/60 s steps, and the renderer paints what is there. The game moves
// between four screens: title, play, paused and game over.
//
// ?seed=N fixes the shuffle. ?shot=start|play|win|loss (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createDuel, EVENT_FLIP, EVENT_LOSE, EVENT_MEND, EVENT_TRICK, EVENT_WIN, PHASE_AWAIT, PHASE_OVER } from './world.js';
import { chooseCard, wardenTaunt } from './ai.js';
import { createAnim } from './anim.js';
import { createSound } from './sound.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, TABLE_SLOTS, aiHandLayout, heartPos, playerHandLayout } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const random = createRandom(seed);
const duel = createDuel(random, 0.75);
const anim = createAnim();
const sound = createSound();
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, duel, anim, random);
  anim.snapLife(duel.state.playerLife, duel.state.aiLife);
  if (name === 'win') anim.bonfire();
  else if (name === 'loss') anim.ashfall();
  // Step the juice once so bursts and floats are mid-flight in the frame.
  anim.step(0.2);
  let painted = 0;
  function paint() {
    // Title: freeze the burn loop mid-way (loop t = 1.4 s → burn 0.5) so the
    // shot shows the paper half-eaten by fire, not a fresh card.
    const t = name === 'start' ? 1.4 : performance.now() / 1000;
    renderer.draw(duel.state, scene.screen, { best: scene.best, anim, hoverIndex: -1, selectedIndex: -1 }, t);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, {
    onPlayCard(index) { playCard(index); },
    onHover() { /* hover lift is read from input.hoverIndex each frame */ },
    onConfirm() {
      if (screen === SCREEN_TITLE) startGame();
      else if (screen === SCREEN_OVER) startGame();
    },
    onRestart() { startGame(); },
    onMute() {
      const muted = sound.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    },
    onPause() {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Back to the table.');
      }
    },
  });

  let screen = SCREEN_TITLE;
  let best = readBest();
  let selectedIndex = -1;
  let lastTrick = null; // v5: the last resolved trick's elements (test handle)
  let pendingEnd = false; // v5: the duel ended, but the final trick's fate
  // still has to play out before the over screen takes the table.
  // Diagnostic handle for automated tests (read-only): the live hand size
  // and phase, so a test can aim at the card that is actually there.
  window.__emberHandSize = () => duel.state.playerHand.length;
  window.__emberPhase = () => duel.state.phase;
  // v5 handles: the live hands (element + value, for steering tricks) and
  // the last resolved trick's elements, so a test can confirm every
  // element has won and lost at least once.
  window.__emberHand = () => duel.state.playerHand.map((c) => ({ el: c.element, v: c.value, mend: c.mend, surge: c.surge }));
  window.__emberAiHand = () => duel.state.aiHand.map((c) => ({ el: c.element, v: c.value, mend: c.mend, surge: c.surge }));
  window.__emberLastTrick = () => lastTrick;
  window.__emberFate = () => (anim.fate
    ? { winnerEl: anim.fate.winnerEl, loserEl: anim.fate.loserEl, t: anim.fate.t }
    : null);
  let accumulator = 0;
  let last = performance.now();
  let lastRound = 1;
  let animTime = 0; // the render clock: frozen while paused, so fire stops too

  function announce(message) {
    status.textContent = message;
  }

  /** Deal-in: every card flies from the deck to its hand slot, staggered. */
  function dealAnim() {
    const pZones = playerHandLayout(duel.state.playerHand.length);
    const aZones = aiHandLayout(duel.state.aiHand.length);
    duel.state.playerHand.forEach((card, i) => {
      anim.slide(`pl-${card.id}`, { x: 640 - 55, y: 360 - 77, angle: 0 }, { x: pZones[i].x, y: pZones[i].y, angle: 0 }, 0.35, null, { delay: i * 0.07, arc: 34, deal: true });
    });
    duel.state.aiHand.forEach((card, i) => {
      anim.slide(`ai-${card.id}`, { x: 640 - 46, y: 360 - 64, angle: 0 }, { x: aZones[i].x, y: aZones[i].y, angle: 0 }, 0.35, null, { delay: 0.08 + i * 0.07, arc: 34, deal: true });
    });
  }

  function startGame() {
    sound.unlock();
    duel.reset();
    pendingEnd = false;
    selectedIndex = -1;
    accumulator = 0;
    lastRound = 1;
    screen = SCREEN_PLAY;
    sound.deal();
    dealAnim();
    announce('Playing. Round 1 — play a card.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (duel.state.tricksWon > best) {
      best = duel.state.tricksWon;
      saveBest(best);
    }
    if (duel.state.playerWon) {
      sound.win();
      anim.bonfire();
    } else {
      sound.lose();
      anim.ashfall();
    }
    announce(duel.state.playerWon
      ? `Victory. Tricks won ${duel.state.tricksWon}, lost ${duel.state.tricksLost}.`
      : `Defeat. Tricks won ${duel.state.tricksWon}, lost ${duel.state.tricksLost}.`);
  }

  function playCard(index) {
    if (screen !== SCREEN_PLAY) return;
    if (duel.state.phase !== PHASE_AWAIT) return;
    if (anim.anyDeal()) return;
    if (index < 0 || index >= duel.state.playerHand.length) return;
    sound.unlock();
    const card = duel.state.playerHand[index];
    const aiCard = chooseCard(duel.state.aiHand, duel.state.playerLife, duel.state.aiLife, duel.wardenSkill, random);
    const from = playerHandLayout(duel.state.playerHand.length)[index];
    const played = duel.playCard(index, aiCard);
    if (!played) return;
    selectedIndex = -1;
    sound.play();
    anim.setGaze(TABLE_SLOTS.player.x + 55);
    anim.slide('played-player', { x: from.x, y: from.y, angle: 0 }, { x: TABLE_SLOTS.player.x, y: TABLE_SLOTS.player.y, angle: 0 }, 0.28, () => {
      // The paper lands and starts to smolder.
      anim.smoke(TABLE_SLOTS.player.x + 55, TABLE_SLOTS.player.y + 20, 4);
    }, { arc: 56 });
    anim.slide('played-ai', { x: 640 - 46, y: 84, angle: 0 }, { x: TABLE_SLOTS.ai.x, y: TABLE_SLOTS.ai.y, angle: 0 }, 0.32, () => {
      anim.smoke(TABLE_SLOTS.ai.x + 55, TABLE_SLOTS.ai.y + 20, 4);
    }, { arc: 44 });
    announce(`You play ${card.name}. The Warden answers face down.`);
  }

  function frame(now) {
    const dt = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    accumulator += dt;
    let events = 0;
    while (accumulator >= STEP) {
      accumulator -= STEP;
      // Paused: the table freezes, particles included.
      if (screen !== SCREEN_PAUSED) anim.step(STEP);
      if (screen === SCREEN_PLAY) events |= duel.step(STEP);
    }
    // The render clock freezes while paused, so flames and smoke stop too.
    if (screen !== SCREEN_PAUSED) animTime += dt;
    if (events & EVENT_FLIP) {
      sound.flip();
      const st0 = duel.state;
      // The Warden's eyes snap to his revealed card.
      if (st0.aiPlayed) {
        anim.setGaze(TABLE_SLOTS.ai.x + 55);
        anim.smoke(TABLE_SLOTS.ai.x + 55, TABLE_SLOTS.ai.y + 20, 4);
      }
    }
    if (events & EVENT_TRICK) {
      const st = duel.state;
      anim.setTrickFx(st.lastWinner, st.lastMargin);
      // THE FATE (v5): the table flares, and each element wins and loses in
      // its own way — the winner's card celebrates, the loser's is defeated
      // in its element's dialect. The winner's ember still flies across to
      // burn out one of the loser's hearts: the shared ritual underneath.
      anim.flare();
      const loserSlot = st.lastWinner === 'player' ? TABLE_SLOTS.ai : st.lastWinner === 'ai' ? TABLE_SLOTS.player : null;
      const winnerSlot = st.lastWinner === 'player' ? TABLE_SLOTS.player : st.lastWinner === 'ai' ? TABLE_SLOTS.ai : null;
      if (st.lastWinner === 'player' || st.lastWinner === 'ai') {
        const loserSide = st.lastWinner === 'player' ? 'ai' : 'player';
        const winnerEl = st.lastWinner === 'player' ? st.playerPlayed.element : st.aiPlayed.element;
        const loserEl = st.lastWinner === 'player' ? st.aiPlayed.element : st.playerPlayed.element;
        anim.startFate(winnerEl, loserEl, st.lastWinner, loserSide,
          { x: winnerSlot.x + 55, y: winnerSlot.y + 77 },
          { x: loserSlot.x + 55, y: loserSlot.y + 77 });
        sound.fate(winnerEl);
        lastTrick = { winner: st.lastWinner, winnerEl, loserEl, margin: st.lastMargin };
        const heartIndex = Math.max(0, Math.min(19, loserSide === 'ai' ? st.aiLife : st.playerLife));
        const hp = heartPos(loserSide, heartIndex);
        anim.emberFlight(
          winnerSlot.x + 55, winnerSlot.y + 77, hp.x, hp.y,
          () => { anim.setBurntHeart(loserSide, heartIndex); anim.smoke(hp.x, hp.y, 5); },
        );
      } else {
        // A tie: both papers smolder down to smoke, nobody burns.
        sound.burn();
        anim.startBurn('both', 'ember', [
          { x: TABLE_SLOTS.player.x + 55, y: TABLE_SLOTS.player.y + 77 },
          { x: TABLE_SLOTS.ai.x + 55, y: TABLE_SLOTS.ai.y + 77 },
        ]);
        lastTrick = { winner: 'tie', winnerEl: null, loserEl: null, margin: 0 };
      }
      if (st.lastWinner === 'player') {
        sound.winTrick();
        anim.floatText(640, 460, `-${st.lastMargin}`, '#f2c94c', 1.4);
        anim.wardenReact('flinch');
      } else if (st.lastWinner === 'ai') {
        sound.loseTrick();
        anim.floatText(640, 460, `-${st.lastMargin}`, '#e5534b', 1.4);
        anim.wardenReact('smug');
      } else {
        anim.floatText(640, 460, 'TIE', '#a8b3a0', 1.1);
      }
      if (events & EVENT_MEND) {
        sound.heal();
        if (st.playerPlayed && st.playerPlayed.mend) {
          anim.setMendGlow('player');
          anim.floatText(1126, 60, '+3 ♥', '#7ec850', 1);
          anim.burst(1126, 48, 'heal', 14);
        }
        if (st.aiPlayed && st.aiPlayed.mend) {
          anim.setMendGlow('ai');
          anim.floatText(154, 60, '+3 ♥', '#7ec850', 1);
          anim.burst(154, 48, 'heal', 14);
        }
      }
      announce(st.message);
    }
    if (events & (EVENT_WIN | EVENT_LOSE)) pendingEnd = true;
    // v5: the over screen waits until the final trick's fate has played
    // out (world.js moves the phase to OVER when the show beat ends).
    if (pendingEnd && duel.state.phase === PHASE_OVER) {
      pendingEnd = false;
      endGame();
    }
    else if (screen === SCREEN_PLAY && duel.state.phase === PHASE_AWAIT && duel.state.trick > 0 && Math.random() < 0.002) {
      // The Warden mutters while it thinks; rare and never during a trick.
      duel.state.message = wardenTaunt(duel.state.aiLife, duel.state.playerLife, random);
    }
    if (screen === SCREEN_PLAY && duel.state.round !== lastRound) {
      lastRound = duel.state.round;
      dealAnim();
    }
    if (screen !== SCREEN_PAUSED) anim.spawnAmbient(dt);
    anim.setLife(duel.state.playerLife, duel.state.aiLife);
    const zones = renderer.draw(duel.state, screen, {
      best,
      anim,
      hoverIndex: input.hoverIndex,
      selectedIndex,
      drag: input.drag,
    }, animTime);
    input.setHitZones(zones);
    requestAnimationFrame(frame);
  }

  announce('Ember Duel. Tap or press Enter to play.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
