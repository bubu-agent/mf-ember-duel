// The burn engine: paper that ignites, embers that fly, hearts that burn
// out. Nothing here knows the rules; it only moves fire, smoke and ash.
//
// The ritual of every trick, in order:
//   1. cards land on the table and smolder (smoke curls, drawn by render)
//   2. the trick resolves — the LOSER's paper ignites (startBurn)
//   3. the winner's ember flies across the table to the loser's heart row
//      (emberFlight) and burns one heart out (burntHeart)
//   4. the loser card crumbles into ash flakes and is gone
// A Mend card never burns: it kindles instead (mendGlow).

const MAX_PARTICLES = 200;

/** Particle recipe per element / effect: colours, gravity, spread, life. */
const ELEMENT_PARTICLES = {
  ember: { colours: ['#f2c94c', '#e5534b', '#ff8c42', '#ffd166'], grav: -30, spread: 90, life: [0.5, 1.0] },
  leaf: { colours: ['#58b368', '#7ec850', '#2c6b38'], grav: 26, spread: 60, life: [0.8, 1.4] },
  stone: { colours: ['#9aa5b1', '#c7cdd4', '#5b6673'], grav: 14, spread: 70, life: [0.4, 0.8] },
  tide: { colours: ['#4fc3f7', '#7fd4ff', '#236a8f'], grav: 10, spread: 80, life: [0.6, 1.1] },
  gold: { colours: ['#f2c94c', '#fff3c4', '#ffd166'], grav: -20, spread: 110, life: [0.7, 1.3] },
  ash: { colours: ['#8a8f98', '#6b6f78', '#a8adb5'], grav: 18, spread: 40, life: [1.2, 2.2] },
  heal: { colours: ['#7ec850', '#b8f29a', '#58b368'], grav: -24, spread: 50, life: [0.7, 1.2] },
};

export function createAnim() {
  const tweens = [];
  const floats = [];
  const particles = [];
  const flights = [];
  let dealCount = 0;
  let trickFx = null; // { winner, margin, t } — the last resolved trick
  let warden = null; // { kind, t } — 'flinch' | 'smug'
  let ambientAcc = 0;
  let smokeAcc = 0;
  let lifeDisplay = { player: 20, ai: 20 };
  let lifeTarget = { player: 20, ai: 20 };
  // The burn in progress: { loser: 'player'|'ai'|'both', element, centres: [{x,y}], t, dur, flakesDone }
  let burn = null;
  // v5 — the element fate in progress: one trick's win AND loss animation,
  // keyed to the two elements on the table. { winnerEl, loserEl, winnerSide,
  // loserSide, winnerCentre: {x,y}, loserCentre: {x,y}, t, dur, fired: {} }
  // fired tracks one-shot spawns already done ('fireball', 'pebbles', 'ring').
  let fate = null;
  const FATE_DUR = 2.0;
  let burntHeart = null; // { side, index, t } — the heart that just burned out
  let mendGlow = null; // { side, t } — a Mend card kindling instead of burning
  let fireGlow = 0; // 0..1, spikes when a trick resolves, lights the whole table
  let gaze = { x: 640, target: 640 }; // where the Warden's eyes are looking

  function ease(k) {
    return k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
  }

  /** Slide a card. opts: { arc (px of mid-flight lift), delay (s), deal (bool) }. */
  function slide(id, from, to, duration, onDone, opts = {}) {
    const delay = opts.delay ?? 0;
    if (opts.deal) dealCount += 1;
    tweens.push({
      id, from: { ...from }, to: { ...to },
      t: -delay / duration, duration, onDone,
      arc: opts.arc ?? 0, deal: !!opts.deal,
    });
  }

  function floatText(x, y, text, colour, scale = 1) {
    floats.push({ x, y, text, colour, t: 0, duration: 1.2, scale });
  }

  /** A burst of element particles at (x, y). Kinds: ember/leaf/stone/tide/gold/ash/heal. */
  function burst(x, y, kind, n = 24) {
    const spec = ELEMENT_PARTICLES[kind] || ELEMENT_PARTICLES.ember;
    for (let i = 0; i < n; i += 1) {
      if (particles.length >= MAX_PARTICLES) particles.shift();
      const a = Math.random() * Math.PI * 2;
      const sp = spec.spread * (0.3 + Math.random() * 0.7);
      const life = spec.life[0] + Math.random() * (spec.life[1] - spec.life[0]);
      particles.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - spec.spread * 0.35,
        life: 0, maxLife: life,
        size: 2 + Math.random() * 3.5,
        colour: spec.colours[Math.floor(Math.random() * spec.colours.length)],
        grav: spec.grav, sway: Math.random() * 6, phase: Math.random() * Math.PI * 2,
        kind: kind === 'tide' || kind === 'leaf' ? 'diamond' : 'spark',
        layer: 'front', ring: false, grow: 0,
      });
    }
  }

  /** An expanding ring, for a card landing or a win. */
  function ring(x, y, colour) {
    if (particles.length >= MAX_PARTICLES) particles.shift();
    particles.push({
      x, y, vx: 0, vy: 0, life: 0, maxLife: 0.5, size: 6,
      colour, grav: 0, sway: 0, phase: 0, kind: 'ring', layer: 'front', ring: true, grow: 0,
    });
  }

  /** Grey smoke wisps rising from (x, y). */
  function smoke(x, y, n = 6) {
    for (let i = 0; i < n; i += 1) {
      if (particles.length >= MAX_PARTICLES) particles.shift();
      particles.push({
        x: x + (Math.random() - 0.5) * 40, y: y + (Math.random() - 0.5) * 10,
        vx: (Math.random() - 0.5) * 8, vy: -(14 + Math.random() * 16),
        life: 0, maxLife: 1.4 + Math.random() * 1.2,
        size: 4 + Math.random() * 5,
        colour: '#9aa0a8',
        grav: -6, sway: 10, phase: Math.random() * Math.PI * 2,
        kind: 'smoke', layer: 'front', ring: false, grow: 14,
      });
    }
  }

  /** Dry leaf flakes: a withered Leaf card crumbling (v5 leaf loss). */
  function leafFlakes(x, y, n = 10) {
    for (let i = 0; i < n; i += 1) {
      if (particles.length >= MAX_PARTICLES) particles.shift();
      particles.push({
        x: x + (Math.random() - 0.5) * 90, y: y + (Math.random() - 0.5) * 120,
        vx: (Math.random() - 0.5) * 22, vy: 12 + Math.random() * 18,
        life: 0, maxLife: 1.6 + Math.random() * 1.2,
        size: 3 + Math.random() * 3.5,
        colour: ['#8a6d2b', '#a8873a', '#58b368', '#6b5a2e'][Math.floor(Math.random() * 4)],
        grav: 6, sway: 16, phase: Math.random() * Math.PI * 2,
        kind: 'leaf', layer: 'front', ring: false, grow: 0,
      });
    }
  }

  /** Stone pebbles: a shattered Stone card, bouncing off the table (v5 stone loss).
   *  floor is the y where they land and bounce. */
  function pebbles(x, y, floor, n = 18) {
    for (let i = 0; i < n; i += 1) {
      if (particles.length >= MAX_PARTICLES) particles.shift();
      const a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.1;
      const sp = 90 + Math.random() * 190;
      particles.push({
        x: x + (Math.random() - 0.5) * 50, y: y + (Math.random() - 0.5) * 40,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 0, maxLife: 1.6 + Math.random() * 0.8,
        size: 3 + Math.random() * 3.5,
        colour: ['#9aa5b1', '#c7cdd4', '#5b6673', '#7d8894'][Math.floor(Math.random() * 4)],
        grav: 520, sway: 0, phase: Math.random() * Math.PI * 2,
        kind: 'pebble', layer: 'front', ring: false, grow: 0, floor,
      });
    }
  }

  /** Foam droplets flung by a Tide wave (v5 tide win). */
  function droplets(x, y, n = 10) {
    for (let i = 0; i < n; i += 1) {
      if (particles.length >= MAX_PARTICLES) particles.shift();
      const a = Math.random() * Math.PI * 2;
      const sp = 40 + Math.random() * 130;
      particles.push({
        x: x + (Math.random() - 0.5) * 60, y: y + (Math.random() - 0.5) * 30,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60,
        life: 0, maxLife: 0.7 + Math.random() * 0.6,
        size: 1.8 + Math.random() * 2.6,
        colour: ['#4fc3f7', '#7fd4ff', '#bfe9ff'][Math.floor(Math.random() * 3)],
        grav: 320, sway: 0, phase: Math.random() * Math.PI * 2,
        kind: 'droplet', layer: 'front', ring: false, grow: 0,
      });
    }
  }

  /** Steam wisps: a Tide card drying up (v5 tide loss). */
  function steam(x, y, n = 4) {
    for (let i = 0; i < n; i += 1) {
      if (particles.length >= MAX_PARTICLES) particles.shift();
      particles.push({
        x: x + (Math.random() - 0.5) * 60, y: y + (Math.random() - 0.5) * 20,
        vx: (Math.random() - 0.5) * 10, vy: -(30 + Math.random() * 26),
        life: 0, maxLife: 1.0 + Math.random() * 0.8,
        size: 5 + Math.random() * 6,
        colour: '#cfe8f5',
        grav: -10, sway: 8, phase: Math.random() * Math.PI * 2,
        kind: 'steam', layer: 'front', ring: false, grow: 18,
      });
    }
  }

  /** Ash flakes: the crumbled paper of a burned card, drifting down. */
  function ashFlakes(x, y, n = 16) {
    for (let i = 0; i < n; i += 1) {
      if (particles.length >= MAX_PARTICLES) particles.shift();
      particles.push({
        x: x + (Math.random() - 0.5) * 80, y: y + (Math.random() - 0.5) * 110,
        vx: (Math.random() - 0.5) * 14, vy: 16 + Math.random() * 22,
        life: 0, maxLife: 1.8 + Math.random() * 1.4,
        size: 2 + Math.random() * 3,
        colour: ['#8a8f98', '#6b6f78', '#c9ccd2'][Math.floor(Math.random() * 3)],
        grav: 4, sway: 12, phase: Math.random() * Math.PI * 2,
        kind: 'ashflake', layer: 'front', ring: false, grow: 0,
      });
    }
  }

  /** The loser's paper ignites. centres: [{x,y}] of the burning card(s). */
  function startBurn(loser, element, centres) {
    burn = { loser, element, centres, t: 0, dur: 1.2, flakesDone: false };
  }

  /** v5 — start one trick's element fate: the WINNER's element celebrates
   *  on the winner's card and the LOSER's element is defeated on the
   *  loser's card. Centres are the card centres on the table. The old
   *  generic burn is now only used for ties (both smolder, nobody wins). */
  function startFate(winnerEl, loserEl, winnerSide, loserSide, winnerCentre, loserCentre) {
    fate = {
      winnerEl, loserEl, winnerSide, loserSide,
      winnerCentre: { ...winnerCentre }, loserCentre: { ...loserCentre },
      t: 0, dur: FATE_DUR, fired: {}, spawnAcc: 0, spiralAcc: 0,
    };
  }

  /** Fate progress 0..1 for the named side ('player' | 'ai'), 0 when no fate. */
  function fateProgress(which) {
    if (!fate) return 0;
    if (fate.winnerSide !== which && fate.loserSide !== which) return 0;
    return Math.min(1, fate.t / fate.dur);
  }

  /** The table's ambient tint while a fate plays: the winning element's
   *  colour, swelling to a peak mid-beat and fading out. Null when idle. */
  function fateTint() {
    if (!fate) return null;
    const p = Math.min(1, fate.t / fate.dur);
    const colour = {
      ember: '#e5534b', leaf: '#58b368', stone: '#9aa5b1', tide: '#4fc3f7',
    }[fate.winnerEl] || '#f2c94c';
    return { colour, alpha: 0.13 * Math.sin(p * Math.PI) };
  }

  /** Burn progress 0..1 for the named side ('player' | 'ai'), 0 when not burning. */
  function burnProgress(which) {
    if (!burn) return 0;
    if (burn.loser === 'both') return Math.min(1, burn.t / burn.dur) * 0.6;
    return burn.loser === which ? Math.min(1, burn.t / burn.dur) : 0;
  }

  /** One bright ember arcs from (x0,y0) to (x1,y1); onArrive runs on landing. */
  function emberFlight(x0, y0, x1, y1, onArrive) {
    flights.push({
      x0, y0, x1, y1,
      cx: (x0 + x1) / 2, cy: Math.min(y0, y1) - 130,
      t: 0, dur: 1.0, onArrive,
    });
  }

  /** Mark one heart as freshly burned out (it smokes for a while). */
  function setBurntHeart(side, index) {
    burntHeart = { side, index, t: 0 };
  }

  /** A Mend card kindles instead of burning: warm green-gold glow on its side. */
  function setMendGlow(side) {
    mendGlow = { side, t: 0 };
  }

  /** The whole table flares warm when a trick resolves. */
  function flare() {
    fireGlow = 1;
  }

  /** Where the Warden's eyes should look (x in table coordinates). */
  function setGaze(x) {
    gaze.target = x;
  }

  /** Win: the campfire becomes a bonfire — gold and ember bursts everywhere. */
  function bonfire() {
    burst(640, 345, 'gold', 46);
    burst(430, 300, 'ember', 30);
    burst(850, 300, 'ember', 30);
    burst(640, 200, 'ember', 24);
    ring(640, 345, '#f2c94c');
    fireGlow = 1;
  }

  /** Loss: grey ash drifting down over the table. */
  function ashfall() {
    for (let i = 0; i < 42; i += 1) {
      if (particles.length >= MAX_PARTICLES) particles.shift();
      particles.push({
        x: Math.random() * 1280, y: -10 - Math.random() * 60,
        vx: (Math.random() - 0.5) * 12, vy: 22 + Math.random() * 26,
        life: 0, maxLife: 2.5 + Math.random() * 2,
        size: 2 + Math.random() * 3,
        colour: ['#8a8f98', '#6b6f78', '#a8adb5'][Math.floor(Math.random() * 3)],
        grav: 6, sway: 8, phase: Math.random() * Math.PI * 2,
        kind: 'ash', layer: 'front', ring: false, grow: 0,
      });
    }
  }

  /** One slow ambient ember every ~0.35 s, rising off the bottom of the table. */
  function spawnAmbient(dt) {
    ambientAcc += dt;
    while (ambientAcc > 0.35) {
      ambientAcc -= 0.35;
      if (particles.length >= MAX_PARTICLES) break;
      particles.push({
        x: Math.random() * 1280, y: 700 + Math.random() * 20,
        vx: (Math.random() - 0.5) * 8, vy: -(10 + Math.random() * 16),
        life: 0, maxLife: 4 + Math.random() * 2,
        size: 1.5 + Math.random() * 2.5,
        colour: Math.random() < 0.7 ? '#f2c94c' : '#ff8c42',
        grav: -4, sway: 5, phase: Math.random() * Math.PI * 2,
        kind: 'mote', layer: 'back', ring: false, grow: 0,
      });
    }
  }

  function setTrickFx(winner, margin) {
    trickFx = { winner, margin, t: 0 };
  }

  function wardenReact(kind) {
    warden = { kind, t: 0 };
  }

  /** The Warden's current pose: scale + eye brightness. Flinch dims, smug flares. */
  function wardenPose() {
    if (!warden) return { scale: 1, dx: 0, eyes: 1 };
    const t = warden.t;
    if (warden.kind === 'flinch') {
      const d = Math.exp(-t * 4);
      return { scale: 1 - 0.04 * d, dx: -5 * Math.sin(t * 24) * d, eyes: 1 - 0.6 * d };
    }
    // smug: a slow satisfied swell, eyes burning brighter.
    return {
      scale: 1 + 0.04 * Math.sin(Math.min(t, 0.6) * Math.PI) * Math.exp(-t * 1.2),
      dx: 0,
      eyes: 1 + 0.7 * Math.sin(Math.min(t, 0.6) * Math.PI) * Math.exp(-t * 1.2),
    };
  }

  /** Life-bar targets; the display glides toward them instead of jumping. */
  function setLife(p, a) {
    lifeTarget = { player: p, ai: a };
  }

  function snapLife(p, a) {
    lifeDisplay = { player: p, ai: a };
    lifeTarget = { player: p, ai: a };
  }

  function step(dt) {
    for (let i = tweens.length - 1; i >= 0; i -= 1) {
      const tw = tweens[i];
      tw.t += dt / tw.duration;
      if (tw.t >= 1) {
        tweens.splice(i, 1);
        if (tw.deal) dealCount = Math.max(0, dealCount - 1);
        if (tw.onDone) tw.onDone();
      }
    }
    for (let i = floats.length - 1; i >= 0; i -= 1) {
      floats[i].t += dt / floats[i].duration;
      if (floats[i].t >= 1) floats.splice(i, 1);
    }
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        particles.splice(i, 1);
        continue;
      }
      p.vy += p.grav * dt;
      p.size += (p.grow || 0) * dt;
      p.x += (p.vx + Math.sin(p.life * 2 + p.phase) * p.sway) * dt;
      p.y += p.vy * dt;
      // Pebbles land on the table and bounce, then settle (v5 stone loss).
      if (p.floor !== undefined && p.y >= p.floor) {
        p.y = p.floor;
        if (Math.abs(p.vy) > 30) {
          p.vy = -p.vy * 0.35;
          p.vx *= 0.6;
        } else {
          p.vy = 0;
          p.vx = 0;
          p.grav = 0;
        }
      }
    }
    // The burn: smoke curls off the paper while it burns, then it crumbles.
    if (burn) {
      burn.t += dt;
      smokeAcc += dt;
      if (smokeAcc > 0.14) {
        smokeAcc = 0;
        for (const c of burn.centres) smoke(c.x, c.y - 40, 1);
      }
      if (!burn.flakesDone && burn.t >= burn.dur * 0.85) {
        burn.flakesDone = true;
        for (const c of burn.centres) ashFlakes(c.x, c.y, 14);
      }
      if (burn.t >= burn.dur + 0.3) burn = null;
    }
    // v5 — the element fate, staged: ignition → peak → settle over 2.0 s.
    // One-shot beats fire once; the rest spawn continuously while their
    // window is open. The loser card's defeat and the winner card's
    // celebration are drawn by the renderer from fate progress; here we
    // only feed it the particles it cannot draw itself.
    if (fate) {
      fate.t += dt;
      const p = Math.min(1, fate.t / fate.dur);
      const lc = fate.loserCentre;
      const wc = fate.winnerCentre;
      // Loser defeats.
      if (fate.loserEl === 'ember' && !fate.fired.fireball) {
        fate.fired.fireball = true;
        burst(lc.x, lc.y, 'ember', 40);
        ring(lc.x, lc.y, '#ff8c42');
        burst(lc.x, lc.y - 30, 'gold', 14);
      }
      if (fate.loserEl === 'leaf' && p > 0.3 && p < 0.85) {
        fate.spawnAcc += dt;
        if (fate.spawnAcc > 0.1) {
          fate.spawnAcc = 0;
          leafFlakes(lc.x, lc.y, 2);
        }
      }
      if (fate.loserEl === 'stone' && p > 0.55 && !fate.fired.pebbles) {
        fate.fired.pebbles = true;
        pebbles(lc.x, lc.y, lc.y + 84, 18);
      }
      if (fate.loserEl === 'tide' && p > 0.2 && p < 0.8) {
        fate.spawnAcc += dt;
        if (fate.spawnAcc > 0.1) {
          fate.spawnAcc = 0;
          steam(lc.x, lc.y, 1);
        }
      }
      // Winner celebrations.
      if (fate.winnerEl === 'ember' && p < 0.75) {
        fate.spawnAcc += dt;
        if (fate.spawnAcc > 0.1) {
          fate.spawnAcc = 0;
          burst(wc.x + (Math.random() - 0.5) * 70, wc.y - 60, 'ember', 2);
        }
      }
      if (fate.winnerEl === 'leaf' && p < 0.7) {
        // Leaves spiral up around the winner card, then drift away.
        fate.spiralAcc += dt;
        if (fate.spiralAcc > 0.07) {
          fate.spiralAcc = 0;
          const a = Math.random() * Math.PI * 2;
          const r = 62 + Math.random() * 18;
          if (particles.length < MAX_PARTICLES) {
            particles.push({
              x: wc.x + Math.cos(a) * r, y: wc.y + Math.sin(a) * r * 0.7,
              vx: -Math.sin(a) * 55, vy: -46 - Math.random() * 26,
              life: 0, maxLife: 1.1 + Math.random() * 0.5,
              size: 3 + Math.random() * 3,
              colour: ['#58b368', '#7ec850', '#2c6b38'][Math.floor(Math.random() * 3)],
              grav: 8, sway: 10, phase: Math.random() * Math.PI * 2,
              kind: 'leaf', layer: 'front', ring: false, grow: 0,
            });
          }
        }
      }
      if (fate.winnerEl === 'stone' && p > 0.3 && !fate.fired.ring) {
        fate.fired.ring = true;
        ring(wc.x, wc.y, '#c7cdd4');
      }
      if (fate.winnerEl === 'tide' && p < 0.55) {
        fate.spawnAcc += dt;
        if (fate.spawnAcc > 0.09) {
          fate.spawnAcc = 0;
          droplets(wc.x + (Math.random() - 0.5) * 80, wc.y + (Math.random() - 0.5) * 60, 3);
        }
      }
      if (fate.t >= fate.dur) fate = null;
    }
    // Ember flights along a quadratic arc.
    for (let i = flights.length - 1; i >= 0; i -= 1) {
      const f = flights[i];
      f.t += dt / f.dur;
      if (f.t >= 1) {
        flights.splice(i, 1);
        if (f.onArrive) f.onArrive();
      }
    }
    fireGlow = Math.max(0, fireGlow - dt * 0.9);
    if (burntHeart) {
      burntHeart.t += dt;
      if (burntHeart.t > 1.6) burntHeart = null;
    }
    if (mendGlow) {
      mendGlow.t += dt;
      if (mendGlow.t > 1.2) mendGlow = null;
    }
    if (trickFx) {
      trickFx.t += dt;
      if (trickFx.t > 0.9) trickFx = null;
    }
    if (warden) {
      warden.t += dt;
      if (warden.t > 1.6) warden = null;
    }
    const gk = Math.min(1, dt * 6);
    gaze.x += (gaze.target - gaze.x) * gk;
    const k = Math.min(1, dt * 5);
    lifeDisplay.player += (lifeTarget.player - lifeDisplay.player) * k;
    lifeDisplay.ai += (lifeTarget.ai - lifeDisplay.ai) * k;
    if (Math.abs(lifeTarget.player - lifeDisplay.player) < 0.01) lifeDisplay.player = lifeTarget.player;
    if (Math.abs(lifeTarget.ai - lifeDisplay.ai) < 0.01) lifeDisplay.ai = lifeTarget.ai;
  }

  /** Current position of tween `id`, or null when it is not running. */
  function pos(id) {
    const tw = tweens.find((t) => t.id === id);
    if (!tw) return null;
    if (tw.t <= 0) return { x: tw.from.x, y: tw.from.y, angle: tw.from.angle ?? 0 };
    const k = ease(Math.min(1, tw.t));
    const arcLift = tw.arc ? -tw.arc * 4 * k * (1 - k) : 0;
    return {
      x: tw.from.x + (tw.to.x - tw.from.x) * k,
      y: tw.from.y + (tw.to.y - tw.from.y) * k + arcLift,
      angle: (tw.from.angle ?? 0) + ((tw.to.angle ?? 0) - (tw.from.angle ?? 0)) * k,
    };
  }

  function has(id) {
    return tweens.some((t) => t.id === id);
  }

  /** True while a deal-in is still flying (input is ignored meanwhile). */
  function anyDeal() {
    return dealCount > 0;
  }

  /** Current point of flight `i` along its arc, for the renderer. */
  function flightPos(f) {
    const t = Math.min(1, f.t);
    const u = 1 - t;
    return {
      x: u * u * f.x0 + 2 * u * t * f.cx + t * t * f.x1,
      y: u * u * f.y0 + 2 * u * t * f.cy + t * t * f.y1,
    };
  }

  return {
    slide, floatText, burst, ring, smoke, ashFlakes,
    leafFlakes, pebbles, droplets, steam,
    startBurn, burnProgress, emberFlight, setBurntHeart, setMendGlow,
    startFate, fateProgress, fateTint,
    flare, setGaze, bonfire, ashfall, spawnAmbient,
    setTrickFx, wardenReact, wardenPose, setLife, snapLife,
    step, pos, has, anyDeal, floats, particles, flights, flightPos,
    get trickFx() { return trickFx; },
    get lifeDisplay() { return lifeDisplay; },
    get burn() { return burn; },
    get fate() { return fate; },
    get burntHeart() { return burntHeart; },
    get mendGlow() { return mendGlow; },
    get fireGlow() { return fireGlow; },
    get gaze() { return gaze; },
    get warden() { return warden; },
  };
}
