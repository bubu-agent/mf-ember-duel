// Every pixel of Ember Duel, v3 — THE BURNING PAPER DUEL.
// The table is a campfire circle. Every played card is a sheet of paper:
// it smolders on the table, and when the trick resolves the LOSER's paper
// ignites — flames eat it from the edges in, it crumbles to ash — while the
// winner's ember flies across and burns out one of the loser's life hearts.
// The Ash Warden is a figure of smoke whose eyes follow the cards.
// Pure drawing — it reads the duel state and the animation state, and never
// changes either.
import { CARD, ELEMENTS, FIELD, FONT, PALETTE, START_LIFE } from './config.js';
import { elementByKey } from './deck.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const AI_CARD = { width: 92, height: 128 };

/** '#rrggbb' + alpha → 'rgba(r,g,b,a)'. */
function hexA(hex, a) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${a})`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Centred hand layout for `count` cards of `size`, with overlap when wide. */
export function handLayout(count, size, y) {
  const gap = CARD.gap;
  const total = count * size.width + (count - 1) * gap;
  const startX = (FIELD.width - total) / 2;
  const out = [];
  for (let i = 0; i < count; i += 1) {
    out.push({ x: startX + i * (size.width + gap), y, w: size.width, h: size.height, index: i });
  }
  return out;
}

export function playerHandLayout(count) {
  return handLayout(count, CARD, 528);
}

export function aiHandLayout(count) {
  return handLayout(count, AI_CARD, 84);
}

export const TABLE_SLOTS = {
  player: { x: 640 - CARD.width - 40, y: 268 },
  ai: { x: 640 + 40, y: 268 },
};

/**
 * True when a pointer at logical (x, y) counts as "dropped on the
 * table": inside the player's table slot (generously expanded), or
 * dragged clearly up out of the hand row. Shared by input (the drop
 * decision) and the renderer (the highlight), so both always agree.
 */
export function isOverPlayerSlot(x, y) {
  const s = TABLE_SLOTS.player;
  const inSlot = x >= s.x - 30 && x <= s.x + CARD.width + 30
    && y >= s.y - 50 && y <= s.y + CARD.height + 60;
  return inSlot || y < 460;
}

/** Centre of the heart pip `index` for a side ('player' | 'ai'). */
export function heartPos(side, index) {
  if (side === 'ai') return { x: 24 + index * 13 + 6, y: 60 };
  return { x: 736 + index * 13 + 6, y: 60 };
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function fit() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = FIELD.width * dpr;
    canvas.height = FIELD.height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  fit();
  window.addEventListener('resize', fit);

  /** One flame tongue: layered teardrop, flickering with time. */
  function drawFlame(x, baseY, h, w, time, seed) {
    const fl = 1 + 0.16 * Math.sin(time * 11 + seed) + 0.08 * Math.sin(time * 23 + seed * 2);
    const layers = [
      { s: 1, c: '#e5534b' },
      { s: 0.68, c: '#ff8c42' },
      { s: 0.4, c: '#ffd166' },
    ];
    for (const L of layers) {
      const hh = h * fl * L.s;
      const ww = w * L.s;
      ctx.fillStyle = L.c;
      ctx.beginPath();
      ctx.moveTo(x, baseY);
      ctx.bezierCurveTo(x - ww * 0.55, baseY - hh * 0.35, x - ww * 0.3, baseY - hh * 0.75, x + Math.sin(time * 9 + seed) * ww * 0.1, baseY - hh);
      ctx.bezierCurveTo(x + ww * 0.3, baseY - hh * 0.75, x + ww * 0.55, baseY - hh * 0.35, x, baseY);
      ctx.fill();
    }
  }

  /** A curl of smoke rising from (x, y), fading as it climbs. */
  function drawSmokeCurl(x, y, h, time, seed) {
    const sway = Math.sin(time * 2 + seed) * 5;
    const g = ctx.createLinearGradient(x, y, x + sway, y - h);
    g.addColorStop(0, 'rgba(154,160,168,0.55)');
    g.addColorStop(1, 'rgba(154,160,168,0)');
    ctx.strokeStyle = g;
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x - 4, y - h * 0.35, x + sway + 4, y - h * 0.6, x + sway, y - h);
    ctx.stroke();
  }

  function drawParticles(anim, layer) {
    if (!anim || !anim.particles) return;
    for (const p of anim.particles) {
      if (p.layer !== layer) continue;
      const k = Math.max(0, 1 - p.life / p.maxLife);
      if (p.ring) {
        const r = 8 + p.life * 260;
        ctx.globalAlpha = k * 0.8;
        ctx.strokeStyle = p.colour;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.stroke();
        continue;
      }
      if (p.kind === 'smoke') {
        // Soft growing grey puff.
        ctx.globalAlpha = k * 0.28;
        ctx.fillStyle = p.colour;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
      if (p.kind === 'ashflake') {
        ctx.globalAlpha = k * 0.9;
        ctx.fillStyle = p.colour;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.phase + p.life * 1.5);
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.7);
        ctx.restore();
        continue;
      }
      ctx.globalAlpha = k;
      ctx.fillStyle = p.colour;
      if (p.kind === 'diamond' || p.kind === 'leaf') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.phase + p.life * 2);
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.6 + 0.4 * k), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  /** Ember flights: bright dots arcing across the table, with a hot trail. */
  function drawFlights(anim) {
    if (!anim || !anim.flights) return;
    for (const f of anim.flights) {
      const p = anim.flightPos(f);
      const t = Math.min(1, f.t);
      ctx.save();
      ctx.shadowColor = '#ff8c42';
      ctx.shadowBlur = 18;
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 0.5 * (1 - t);
      ctx.fillStyle = '#ff8c42';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function drawTable(time, anim, screen) {
    const g = ctx.createRadialGradient(640, 340, 80, 640, 360, 820);
    g.addColorStop(0, PALETTE.feltLight);
    g.addColorStop(0.6, PALETTE.felt);
    g.addColorStop(1, PALETTE.feltDark);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // The fire's warmth: a permanent warm glow at the pit, flaring on resolve.
    const glow = (anim ? anim.fireGlow : 0);
    const fg = ctx.createRadialGradient(640, 345, 20, 640, 345, 430);
    fg.addColorStop(0, `rgba(255,140,66,${0.14 + glow * 0.3})`);
    fg.addColorStop(1, 'rgba(255,140,66,0)');
    ctx.fillStyle = fg;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // v5 — the table itself tints to the winning element for one beat.
    if (anim && anim.fateTint) {
      const tint = anim.fateTint();
      if (tint && tint.alpha > 0.004) {
        const tg = ctx.createRadialGradient(640, 345, 60, 640, 345, 560);
        tg.addColorStop(0, hexA(tint.colour, tint.alpha));
        tg.addColorStop(1, hexA(tint.colour, 0));
        ctx.fillStyle = tg;
        ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      }
    }
    // Scorched ring where cards burn, around the pit — not on the title,
    // where it reads as a stray puddle behind the burning card.
    if (screen !== SCREEN_TITLE) {
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.ellipse(640, 345, 130, 62, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Vignette: the table glows in the middle, dark at the edges.
    const v = ctx.createRadialGradient(640, 360, 240, 640, 360, 780);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(0,0,0,0.42)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Stitched border ring + a soft inner ring.
    ctx.strokeStyle = 'rgba(242,201,76,0.4)';
    ctx.lineWidth = 3;
    ctx.setLineDash([1, 10]);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.ellipse(640, 360, 560, 250, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(640, 360, 540, 232, 0, 0, Math.PI * 2);
    ctx.stroke();
    // Slow drifting ember motes, purely decorative.
    ctx.fillStyle = 'rgba(242,201,76,0.10)';
    for (let i = 0; i < 14; i += 1) {
      const x = (i * 173 + time * 12) % 1280;
      const y = 120 + ((i * 97) % 480) + Math.sin(time * 0.7 + i) * 8;
      ctx.beginPath();
      ctx.arc(x, y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    drawParticles(anim, 'back');
  }

  /** The campfire at the centre of the table: a ring of stones, one flame. */
  function drawCampfire(cx, cy, time, anim) {
    const glow = anim ? anim.fireGlow : 0;
    // Warm halo behind the flame.
    const halo = ctx.createRadialGradient(cx, cy, 4, cx, cy, 70 + glow * 50);
    halo.addColorStop(0, `rgba(255,140,66,${0.3 + glow * 0.35})`);
    halo.addColorStop(1, 'rgba(255,140,66,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, 70 + glow * 50, 0, Math.PI * 2);
    ctx.fill();
    // Stones in a ring.
    ctx.fillStyle = '#6b6f78';
    ctx.strokeStyle = '#3a3d44';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2 + 0.2;
      const sx = cx + Math.cos(a) * 42;
      const sy = cy + Math.sin(a) * 20;
      ctx.beginPath();
      ctx.ellipse(sx, sy, 11, 7, a, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    // The flame itself, taller when the table flares.
    drawFlame(cx, cy + 12, 34 + glow * 34, 26, time, 3);
    // "VS" etched above the fire, between the two cards.
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 18px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('VS', cx, cy - 44);
    ctx.textBaseline = 'alphabetic';
  }

  /** The Ash Warden: a figure of smoke, eyes following the cards, heart an ember. */
  function drawWardenMedallion(cx, cy, r, time, anim) {
    const pose = anim ? anim.wardenPose() : { scale: 1, dx: 0, eyes: 1 };
    const breathe = 1 + 0.03 * Math.sin(time * 1.6);
    const s = pose.scale * breathe;
    const gazeOff = anim ? Math.max(-1, Math.min(1, (anim.gaze.x - 640) / 160)) * r * 0.14 : 0;
    ctx.save();
    ctx.translate(cx + pose.dx, cy);
    ctx.scale(s, s);
    // Dark disc behind the smoke, gold rim.
    ctx.fillStyle = 'rgba(16,10,8,0.85)';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = PALETTE.gold;
    ctx.stroke();
    // The smoke body: layered translucent blobs, always rising and swaying.
    for (let i = 0; i < 6; i += 1) {
      const by = -r * 0.55 + i * r * 0.24 + Math.sin(time * 1.3 + i * 1.4) * 3;
      const bx = Math.sin(time * 0.9 + i * 1.7) * 4;
      const br = r * 0.42 * (1 - i * 0.05);
      ctx.fillStyle = `rgba(150,155,165,${0.3 - i * 0.02})`;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
    }
    // Two glowing eyes, tracking the cards.
    ctx.save();
    ctx.shadowColor = '#ffb347';
    ctx.shadowBlur = 14 * pose.eyes;
    ctx.globalAlpha = Math.max(0.35, Math.min(1.4, pose.eyes));
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(-r * 0.2 + gazeOff, -r * 0.08, r * 0.11, 0, Math.PI * 2);
    ctx.arc(r * 0.2 + gazeOff, -r * 0.08, r * 0.11, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // His heart is an ember, burning at the bottom of the smoke.
    drawFlame(0, r * 0.72, r * 0.42, r * 0.34, time, 7);
    ctx.restore();
  }

  /** A card back as charred paper: dark, burnt edges, one glowing ember. */
  function drawCardBack(x, y, w, h, flip) {
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    ctx.scale(Math.max(0.08, Math.abs(Math.cos(flip))), 1);
    ctx.translate(-w / 2, -h / 2);
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 4;
    roundRect(ctx, 0, 0, w, h, 12);
    ctx.fillStyle = '#241610';
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#3a2418';
    ctx.stroke();
    // Scorched inner border.
    roundRect(ctx, 8, 8, w - 16, h - 16, 8);
    ctx.strokeStyle = 'rgba(255,140,66,0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // One ember, still glowing in the char.
    ctx.save();
    ctx.shadowColor = '#ff8c42';
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#ff8c42';
    ctx.font = `bold ${Math.round(h * 0.3)}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('▲', w / 2, h / 2 - 8);
    ctx.restore();
    ctx.fillStyle = '#ff8c42';
    ctx.font = `bold ${Math.round(h * 0.085)}px ${FONT}`;
    ctx.fillText('EMBER DUEL', w / 2, h - 18);
    ctx.textBaseline = 'alphabetic';
    ctx.restore();
  }

  /** The char creeping in from the edges as a card burns (0..1), plus flames. */
  function drawCharOverlay(w, h, burn, time, seed) {
    if (burn <= 0) return;
    // Black eats in from the edges: a radial mask whose clear centre shrinks.
    const r0 = Math.max(2, (1 - burn) * 88);
    const g = ctx.createRadialGradient(w / 2, h / 2, r0, w / 2, h / 2, 100);
    g.addColorStop(0, 'rgba(10,5,3,0)');
    g.addColorStop(0.75, `rgba(10,5,3,${0.55 * burn})`);
    g.addColorStop(1, `rgba(10,5,3,${0.92 * burn})`);
    roundRect(ctx, 0, 0, w, h, CARD.radius);
    ctx.fillStyle = g;
    ctx.fill();
    // Glowing embers sitting on the char line.
    const n = 8;
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * Math.PI * 2 + seed * 0.7;
      const rr = r0 + 5 + ((i * 37 + seed * 13) % 9);
      const ex = w / 2 + Math.cos(a) * rr * 0.62;
      const ey = h / 2 + Math.sin(a) * rr * 0.85;
      if (ex < 2 || ex > w - 2 || ey < 2 || ey > h - 2) continue;
      const flick = 0.5 + 0.5 * Math.sin(time * 13 + i * 2.1 + seed);
      ctx.fillStyle = `rgba(255,${Math.round(140 + 60 * flick)},66,${0.35 + 0.55 * flick * burn})`;
      ctx.beginPath();
      ctx.arc(ex, ey, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    // Flame tongues licking up from the bottom edge.
    const flames = 3;
    for (let i = 0; i < flames; i += 1) {
      const fx = w * (0.22 + i * 0.28);
      drawFlame(fx, h - 2, 20 + burn * 30, 16, time, seed + i * 3);
    }
  }

  /** v5 — cracks spiderwebbing across a Stone card as it shatters.
   *  Seeded by the card id so the same card always cracks the same way;
   *  the number of visible cracks grows with progress 0..1. */
  function drawCracks(w, h, p, seed) {
    let s = seed * 7919 + 17;
    const next = () => {
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      return s / 0x7fffffff;
    };
    const shown = Math.ceil(p * 7);
    ctx.save();
    ctx.strokeStyle = 'rgba(38,44,52,0.85)';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    for (let i = 0; i < shown; i += 1) {
      // Each crack starts at a random edge point and wanders inward.
      const edge = Math.floor(next() * 4);
      let cx = edge === 0 ? next() * w : edge === 1 ? next() * w : edge === 2 ? 0 : w;
      let cy = edge === 0 ? 0 : edge === 1 ? h : next() * h;
      if (edge === 2) cy = next() * h;
      if (edge === 3) cy = next() * h;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      const segs = 3 + Math.floor(next() * 2);
      for (let j = 0; j < segs; j += 1) {
        cx += (next() - 0.5) * 46;
        cy += (next() - 0.5) * 46;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  /** v5 — a sprout growing from the bottom edge of a winning Leaf card:
   *  a stem that rises with progress, two leaves unfurling after it. */
  function drawSprout(cx, baseY, p, time) {
    const h = 48 * Math.min(1, p * 1.15);
    if (h < 3) return;
    const sway = Math.sin(time * 2.2) * 3 * p;
    ctx.save();
    ctx.strokeStyle = '#2c6b38';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, baseY);
    ctx.quadraticCurveTo(cx + sway * 0.4, baseY - h * 0.55, cx + sway, baseY - h);
    ctx.stroke();
    // Leaves unfurl once the stem is tall enough.
    const leafScale = Math.max(0, Math.min(1, (p - 0.4) / 0.45));
    if (leafScale > 0.05) {
      const tipX = cx + sway;
      const tipY = baseY - h;
      ctx.fillStyle = '#58b368';
      for (const dir of [-1, 1]) {
        ctx.save();
        ctx.translate(tipX, tipY - 4);
        ctx.rotate(dir * 0.7);
        ctx.scale(leafScale, leafScale);
        ctx.beginPath();
        ctx.ellipse(dir * 9, -2, 11, 5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      if (p > 0.7) {
        ctx.fillStyle = '#7ec850';
        ctx.beginPath();
        ctx.ellipse(tipX, tipY - 12, 5, 8, sway * 0.02, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  /** v5 — the Tide winner's wave: a wall of water sweeping across the
   *  table from the winner's card toward the loser's, foam on its edge. */
  function drawWave(fate, time) {
    const p = Math.min(1, fate.t / fate.dur);
    const ease = p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2;
    const x0 = fate.winnerCentre.x;
    const x1 = fate.loserCentre.x;
    const lead = x0 + (x1 - x0) * ease;
    const dir = x1 >= x0 ? 1 : -1;
    const alpha = p < 0.85 ? 0.45 : 0.45 * (1 - (p - 0.85) / 0.15);
    ctx.save();
    // The body of the wave: a translucent band behind the leading edge.
    const bw = 190;
    const g = ctx.createLinearGradient(lead - dir * bw, 0, lead, 0);
    g.addColorStop(0, 'rgba(79,195,247,0)');
    g.addColorStop(1, `rgba(79,195,247,${alpha})`);
    ctx.fillStyle = g;
    ctx.fillRect(Math.min(lead - dir * bw, lead), 210, bw, 220);
    // The foam crest: a wavy white edge that leads the wave.
    ctx.strokeStyle = `rgba(255,255,255,${0.85 * (alpha / 0.45)})`;
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let y = 210; y <= 430; y += 12) {
      const wob = Math.sin(y * 0.09 + time * 7) * 7;
      const wx = lead + wob * dir;
      if (y === 210) ctx.moveTo(wx, y);
      else ctx.lineTo(wx, y);
    }
    ctx.stroke();
    // Foam bubbles riding the crest.
    ctx.fillStyle = `rgba(255,255,255,${0.7 * (alpha / 0.45)})`;
    for (let i = 0; i < 8; i += 1) {
      const fy = 220 + i * 26 + Math.sin(time * 5 + i * 2) * 4;
      ctx.beginPath();
      ctx.arc(lead + (Math.sin(fy * 0.11 + time * 6) * 6) * dir, fy, 3 + (i % 3), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /** v5 — one played card under an element fate. `side` is 'player' | 'ai'.
   *  The LOSER's card is defeated in its own element's way; the WINNER's
   *  card celebrates in its element's way. Ties never reach this function
   *  (they still use the generic burn). */
  function drawFatedCard(x, y, card, side, fate, time, opts = {}) {
    const p = Math.min(1, fate.t / fate.dur);
    const isWinner = fate.winnerSide === side;
    const el = isWinner ? fate.winnerEl : fate.loserEl;
    if (!isWinner) {
      // ---- the loser's defeat, in its own element's way ----
      if (el === 'ember') {
        // FIREBALL: the paper erupts — it chars fast, flames eat it from
        // both edges, and by the end nothing is left but an ash smudge.
        if (p >= 1) {
          ctx.fillStyle = 'rgba(60,60,64,0.35)';
          ctx.beginPath();
          ctx.ellipse(x + CARD.width / 2, y + CARD.height - 12, 46, 11, 0, 0, Math.PI * 2);
          ctx.fill();
          return;
        }
        ctx.save();
        if (p < 0.45) {
          // The fireball itself: a hot glow swelling behind the card.
          const ga = (1 - p / 0.45) * 0.6;
          const gg = ctx.createRadialGradient(x + 55, y + 77, 8, x + 55, y + 77, 130);
          gg.addColorStop(0, `rgba(255,190,80,${ga})`);
          gg.addColorStop(0.5, `rgba(255,110,50,${ga * 0.55})`);
          gg.addColorStop(1, 'rgba(255,110,50,0)');
          ctx.fillStyle = gg;
          ctx.fillRect(x - 80, y - 80, 270, 314);
        }
        ctx.globalAlpha = p > 0.8 ? 1 - (p - 0.8) / 0.2 : 1;
        drawCard(x, y, card, opts);
        ctx.translate(x, y);
        drawCharOverlay(CARD.width, CARD.height, Math.min(1, p * 1.7), time, card.id);
        // Flames lick from the bottom AND the top — the whole card is alight.
        drawFlame(CARD.width * 0.3, CARD.height - 2, 26 + p * 34, 18, time, card.id + 1);
        drawFlame(CARD.width * 0.72, CARD.height - 2, 22 + p * 30, 15, time, card.id + 5);
        drawFlame(CARD.width * 0.5, 8, 14 + p * 18, 12, time, card.id + 9);
        ctx.restore();
        return;
      }
      if (el === 'leaf') {
        // WITHER: the green drains to brown, the paper crinkles and
        // crumbles into dry flakes (the flakes are particles).
        if (p >= 1) {
          ctx.fillStyle = 'rgba(107,90,46,0.4)';
          ctx.beginPath();
          ctx.ellipse(x + CARD.width / 2, y + CARD.height - 12, 44, 10, 0, 0, Math.PI * 2);
          ctx.fill();
          return;
        }
        ctx.save();
        ctx.globalAlpha = p > 0.75 ? 1 - (p - 0.75) / 0.25 : 1;
        ctx.translate(x + CARD.width / 2, y + CARD.height / 2);
        ctx.rotate(Math.sin(p * Math.PI) * 0.035);
        ctx.scale(1 - 0.05 * p, 1 - 0.03 * p);
        ctx.translate(-CARD.width / 2, -CARD.height / 2);
        drawCard(0, 0, card, opts);
        // The brown of dead leaves creeps over the face.
        ctx.fillStyle = `rgba(122,90,44,${0.62 * p})`;
        roundRect(ctx, 0, 0, CARD.width, CARD.height, CARD.radius);
        ctx.fill();
        ctx.restore();
        return;
      }
      if (el === 'stone') {
        // SHATTER: cracks spiderweb across the stone, then it breaks into
        // pebbles (the pebbles are particles that bounce off the table).
        if (p >= 0.9) {
          ctx.fillStyle = 'rgba(90,96,104,0.4)';
          ctx.beginPath();
          ctx.ellipse(x + CARD.width / 2, y + CARD.height - 12, 46, 11, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(155,165,177,0.7)';
          for (let i = 0; i < 5; i += 1) {
            const px = x + 18 + i * 16 + ((card.id * (i + 3)) % 9);
            ctx.beginPath();
            ctx.arc(px, y + CARD.height - 14 - ((i * 7) % 8), 3.5, 0, Math.PI * 2);
            ctx.fill();
          }
          return;
        }
        ctx.save();
        ctx.globalAlpha = p > 0.8 ? 1 - (p - 0.8) / 0.2 : 1;
        drawCard(x, y, card, opts);
        ctx.save();
        ctx.translate(x, y);
        ctx.fillStyle = `rgba(155,165,177,${0.3 * p})`;
        roundRect(ctx, 0, 0, CARD.width, CARD.height, CARD.radius);
        ctx.fill();
        drawCracks(CARD.width, CARD.height, p, card.id);
        ctx.restore();
        ctx.restore();
        return;
      }
      // tide — EVAPORATE: the water washes over the card, then dries into
      // steam and leaves a pale salt stain that fades.
      if (p >= 1) {
        ctx.fillStyle = 'rgba(207,232,245,0.28)';
        ctx.beginPath();
        ctx.ellipse(x + CARD.width / 2, y + CARD.height / 2, 46, 62, 0, 0, Math.PI * 2);
        ctx.fill();
        return;
      }
      ctx.save();
      ctx.globalAlpha = p > 0.8 ? 1 - (p - 0.8) / 0.2 : 1;
      drawCard(x, y, card, opts);
      ctx.save();
      ctx.translate(x, y);
      // The blue wash swells, then evaporates away.
      ctx.fillStyle = `rgba(79,195,247,${0.38 * Math.sin(Math.min(1, p * 1.25) * Math.PI)})`;
      roundRect(ctx, 0, 0, CARD.width, CARD.height, CARD.radius);
      ctx.fill();
      // The salt stain blooms as the water leaves.
      if (p > 0.55) {
        const sa = 0.4 * Math.min(1, (p - 0.55) / 0.3) * (1 - Math.max(0, (p - 0.85) / 0.15));
        ctx.fillStyle = `rgba(230,242,248,${sa})`;
        ctx.beginPath();
        ctx.ellipse(CARD.width / 2, CARD.height / 2, 40, 56, 0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(CARD.width / 2 + 12, CARD.height / 2 - 20, 18, 24, -0.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      ctx.restore();
      return;
    }
    // ---- the winner's celebration, in its own element's way ----
    if (el === 'ember') {
      // The card burns hotter: flame tongues rise off its top edge and a
      // pulsing ember halo wraps it.
      ctx.save();
      const glowA = 0.3 + 0.25 * Math.sin(p * Math.PI * 2);
      const gg = ctx.createRadialGradient(x + 55, y + 77, 10, x + 55, y + 77, 120);
      gg.addColorStop(0, `rgba(255,140,66,${glowA})`);
      gg.addColorStop(1, 'rgba(255,140,66,0)');
      ctx.fillStyle = gg;
      ctx.fillRect(x - 70, y - 70, 250, 294);
      drawCard(x, y, card, { ...opts, glow: '#ff8c42' });
      drawFlame(x + CARD.width * 0.28, y + 8, 16 + p * 16, 14, time, card.id + 2);
      drawFlame(x + CARD.width * 0.5, y + 4, 20 + p * 18, 16, time, card.id + 6);
      drawFlame(x + CARD.width * 0.74, y + 8, 15 + p * 14, 13, time, card.id + 10);
      ctx.restore();
      return;
    }
    if (el === 'leaf') {
      // A sprout grows out of the winner card and unfurls its leaves.
      ctx.save();
      const gg = ctx.createRadialGradient(x + 55, y + 77, 10, x + 55, y + 77, 110);
      gg.addColorStop(0, `rgba(126,200,80,${0.22 + 0.12 * Math.sin(p * Math.PI)})`);
      gg.addColorStop(1, 'rgba(126,200,80,0)');
      ctx.fillStyle = gg;
      ctx.fillRect(x - 60, y - 60, 230, 274);
      drawCard(x, y, card, { ...opts, glow: '#7ec850' });
      drawSprout(x + CARD.width / 2, y + CARD.height + 2, p, time);
      ctx.restore();
      return;
    }
    if (el === 'stone') {
      // A gleam sweeps across the stone like light over polished rock,
      // with a bright rim and a shockwave ring as the light passes.
      ctx.save();
      const gg = ctx.createRadialGradient(x + 55, y + 77, 10, x + 55, y + 77, 120);
      gg.addColorStop(0, `rgba(199,205,212,${0.28 + 0.14 * Math.sin(p * Math.PI)})`);
      gg.addColorStop(1, 'rgba(199,205,212,0)');
      ctx.fillStyle = gg;
      ctx.fillRect(x - 70, y - 70, 250, 294);
      drawCard(x, y, card, { ...opts, glow: '#e8ecf0' });
      const sheen = Math.sin(Math.min(1, p * 1.2) * Math.PI);
      const bx = -CARD.width + p * CARD.width * 3;
      ctx.save();
      ctx.translate(x, y);
      roundRect(ctx, 0, 0, CARD.width, CARD.height, CARD.radius);
      ctx.clip();
      ctx.rotate(-0.5);
      ctx.fillStyle = `rgba(255,255,255,${0.55 * sheen})`;
      ctx.fillRect(bx - 44, -CARD.height, 40, CARD.height * 3);
      ctx.fillStyle = `rgba(255,255,255,${0.3 * sheen})`;
      ctx.fillRect(bx - 8, -CARD.height, 14, CARD.height * 3);
      ctx.restore();
      // Bright rim while the gleam crosses, then a shockwave ring.
      ctx.strokeStyle = `rgba(255,255,255,${0.55 * sheen})`;
      ctx.lineWidth = 2.5;
      roundRect(ctx, x, y, CARD.width, CARD.height, CARD.radius);
      ctx.stroke();
      if (p > 0.3) {
        const rp = Math.min(1, (p - 0.3) / 0.6);
        ctx.strokeStyle = `rgba(199,205,212,${0.8 * (1 - rp)})`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(x + CARD.width / 2, y + CARD.height / 2, 62 + rp * 80, 44 + rp * 56, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }
    // tide — the winner ripples: a blue glow and an expanding ripple ring.
    ctx.save();
    const gg = ctx.createRadialGradient(x + 55, y + 77, 10, x + 55, y + 77, 120);
    gg.addColorStop(0, `rgba(79,195,247,${0.25 + 0.15 * Math.sin(p * Math.PI)})`);
    gg.addColorStop(1, 'rgba(79,195,247,0)');
    ctx.fillStyle = gg;
    ctx.fillRect(x - 70, y - 70, 250, 294);
    drawCard(x, y, card, { ...opts, glow: '#4fc3f7' });
    if (p > 0.25 && p < 0.7) {
      const rp = (p - 0.25) / 0.45;
      ctx.strokeStyle = `rgba(127,212,255,${0.7 * (1 - rp)})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(x + CARD.width / 2, y + CARD.height / 2, 60 + rp * 90, 40 + rp * 60, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawCard(x, y, card, opts = {}) {
    const w = opts.w ?? CARD.width;
    const h = opts.h ?? CARD.height;
    const el = elementByKey(card.element);
    const flip = opts.flip ?? 0;
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    ctx.scale(Math.max(0.08, Math.abs(Math.cos(flip))), 1);
    ctx.translate(-w / 2, -h / 2);
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 4;
    if (opts.glow) {
      ctx.shadowColor = opts.glow;
      ctx.shadowBlur = 24;
    }
    if (opts.kindle) {
      ctx.shadowColor = '#7ec850';
      ctx.shadowBlur = 26;
    }
    roundRect(ctx, 0, 0, w, h, CARD.radius);
    // Element-tinted gradient: coloured at the top, ivory below.
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, hexA(el.colour, 0.34));
    bg.addColorStop(0.45, '#f7f3e8');
    bg.addColorStop(1, '#efe7d2');
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.lineWidth = card.surge ? 4 : 2;
    ctx.strokeStyle = card.surge ? PALETTE.gold : '#3a3a3a';
    ctx.stroke();
    // Ornamental inner border.
    roundRect(ctx, 5, 5, w - 10, h - 10, CARD.radius - 4);
    ctx.strokeStyle = 'rgba(242,201,76,0.55)';
    ctx.lineWidth = 1;
    ctx.stroke();
    // Big element glyph watermark behind the value.
    ctx.fillStyle = hexA(el.colour, 0.13);
    ctx.font = `bold ${Math.round(h * 0.72)}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(el.glyph, w / 2, h * 0.58);
    // Element band: the dark shade, so the white name stays readable.
    ctx.fillStyle = el.dark;
    roundRect(ctx, 0, 0, w, h * 0.26, CARD.radius);
    ctx.fill();
    ctx.fillRect(0, h * 0.16, w, h * 0.1);
    ctx.fillStyle = '#fff';
    ctx.font = `bold ${Math.round(h * 0.13)}px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(`${el.glyph} ${el.name.toUpperCase()}`, 10, h * 0.13);
    // Corner mini-values, top-left and bottom-right (rotated).
    ctx.fillStyle = el.dark;
    ctx.font = `bold ${Math.round(h * 0.11)}px ${FONT}`;
    ctx.fillText(String(card.value), 9, h * 0.35);
    ctx.save();
    ctx.translate(w - 9, h * 0.66);
    ctx.rotate(Math.PI);
    ctx.fillText(String(card.value), 0, 0);
    ctx.restore();
    // Big value, with a soft drop shadow.
    ctx.fillStyle = '#1c1c1c';
    ctx.shadowColor = 'rgba(0,0,0,0.28)';
    ctx.shadowBlur = 5;
    ctx.shadowOffsetY = 2;
    ctx.font = `bold ${Math.round(h * 0.42)}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(String(card.value), w / 2, h * 0.56);
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    // Keyword badge as a pill.
    const label = card.surge ? '◆ SURGE' : card.mend ? '✚ MEND · HEAL 3' : '—';
    ctx.font = `bold ${Math.round(h * 0.085)}px ${FONT}`;
    const tw = ctx.measureText(label).width;
    const pillW = tw + 16;
    const pillH = h * 0.115;
    const pillX = (w - pillW) / 2;
    const pillY = h * 0.74;
    if (card.surge || card.mend) {
      roundRect(ctx, pillX, pillY, pillW, pillH, pillH / 2);
      ctx.fillStyle = card.surge ? '#8a6d00' : '#2c6b38';
      ctx.fill();
      ctx.fillStyle = '#fff';
    } else {
      ctx.fillStyle = '#5b6673';
    }
    ctx.fillText(label, w / 2, pillY + pillH / 2 + 1);
    // Deterministic speckle texture, seeded by the card id.
    let s = card.id * 97 + 13;
    const next = () => {
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      return s / 0x7fffffff;
    };
    ctx.fillStyle = 'rgba(60,40,20,0.05)';
    for (let i = 0; i < 12; i += 1) {
      ctx.beginPath();
      ctx.arc(next() * w, next() * h, 1 + next() * 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    // Name, small caps at the bottom.
    ctx.font = `${Math.round(h * 0.075)}px ${FONT}`;
    ctx.fillStyle = '#6b6b6b';
    ctx.fillText(card.name, w / 2, h * 0.9);
    ctx.restore();
  }

  /** A played card, burning if it lost the trick. burn 0..1, time for flicker. */
  function drawBurningCard(x, y, card, burn, time, opts = {}) {
    if (burn >= 1) {
      // Nothing left but an ash smudge where the paper was.
      ctx.fillStyle = 'rgba(60,60,64,0.35)';
      ctx.beginPath();
      ctx.ellipse(x + CARD.width / 2, y + CARD.height - 12, 42, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    ctx.save();
    if (burn > 0.5) {
      // The paper curls as it dies.
      ctx.translate(x + CARD.width / 2, y + CARD.height / 2);
      ctx.rotate(Math.sin(time * 6 + card.id) * 0.02 * burn);
      ctx.translate(-CARD.width / 2, -CARD.height / 2);
      ctx.globalAlpha = 1 - Math.max(0, (burn - 0.8) / 0.2) * 0.5;
      drawCard(0, 0, card, opts);
      drawCharOverlay(CARD.width, CARD.height, burn, time, card.id);
      ctx.restore();
      return;
    }
    drawCard(x, y, card, opts);
    if (burn > 0) {
      ctx.save();
      ctx.translate(x, y);
      drawCharOverlay(CARD.width, CARD.height, burn, time, card.id);
      ctx.restore();
    }
    ctx.restore();
  }

  function heartRow(x, y, shown, alignLeft, side, anim) {
    const size = 13;
    const step = 13;
    const startX = alignLeft ? x : x - START_LIFE * step;
    const bh = anim ? anim.burntHeart : null;
    for (let i = 0; i < START_LIFE; i += 1) {
      const frac = shown - i;
      let scale = 1;
      let alpha = 1;
      let alive = true;
      if (frac >= 1) {
        scale = 1;
      } else if (frac <= 0) {
        alive = false;
        scale = 0.85;
        alpha = 0.35;
      } else {
        // The pip currently emptying (or refilling): pop it.
        scale = 1 + 0.6 * Math.sin(Math.PI * frac);
        alpha = 0.35 + 0.65 * frac;
      }
      const cx = startX + i * step + size / 2;
      const cy = y + size / 2;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(scale, scale);
      ctx.globalAlpha = alpha;
      // A heart that just burned out: blackened, smoking.
      if (bh && bh.side === side && bh.index === i && bh.t < 1.6) {
        ctx.fillStyle = '#1a1512';
        ctx.font = `${size}px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('♥', 0, 0);
        ctx.globalAlpha = Math.max(0, 1 - bh.t / 1.6) * 0.6;
        ctx.fillStyle = '#9aa0a8';
        ctx.beginPath();
        ctx.arc(2, -10 - bh.t * 14, 3.5, 0, Math.PI * 2);
        ctx.fill();
        if (bh.t < 0.7) {
          ctx.globalAlpha = (1 - bh.t / 0.7) * 0.9;
          ctx.fillStyle = '#ff8c42';
          ctx.beginPath();
          ctx.arc(0, 0, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        ctx.fillStyle = alive ? '#ff6b5e' : 'rgba(255,255,255,0.16)';
        ctx.font = `${size}px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('♥', 0, 0);
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    ctx.textBaseline = 'alphabetic';
  }

  function lifeBar(x, y, w, life, side, anim) {
    const shown = anim && anim.lifeDisplay
      ? (side === 'left' ? anim.lifeDisplay.ai : anim.lifeDisplay.player)
      : life;
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    roundRect(ctx, x, y, w, 16, 8);
    ctx.fill();
    const frac = Math.max(0, shown / START_LIFE);
    const grad = ctx.createLinearGradient(x, y, x + w, y);
    grad.addColorStop(0, '#e5534b');
    grad.addColorStop(1, '#f2c94c');
    ctx.fillStyle = grad;
    if (frac > 0) {
      roundRect(ctx, x, y, Math.max(16, w * frac), 16, 8);
      ctx.fill();
    }
    // Gold rim on the bar.
    ctx.strokeStyle = 'rgba(242,201,76,0.35)';
    ctx.lineWidth = 1;
    roundRect(ctx, x, y, w, 16, 8);
    ctx.stroke();
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 20px ' + FONT;
    ctx.textBaseline = 'middle';
    if (side === 'left') {
      ctx.textAlign = 'left';
      ctx.fillText(`${Math.max(0, life)} ♥`, x + w + 10, y + 8);
    } else {
      ctx.textAlign = 'right';
      ctx.fillText(`${Math.max(0, life)} ♥`, x - 10, y + 8);
    }
    ctx.textBaseline = 'alphabetic';
    heartRow(x, y + 24, shown, side === 'left', side === 'left' ? 'ai' : 'player', anim);
  }

  function messageLine(text) {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    roundRect(ctx, 240, 486, 800, 34, 17);
    ctx.fill();
    ctx.strokeStyle = 'rgba(242,201,76,0.3)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = PALETTE.text;
    ctx.font = `16px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 640, 504);
    ctx.textBaseline = 'alphabetic';
  }

  function legend() {
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `13px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('▲ Ember beats ◆ Leaf  ·  ◆ Leaf beats ● Stone  ·  ● Stone beats ■ Tide  ·  ■ Tide beats ▲ Ember  ·  advantage +4', 24, 700);
    ctx.textAlign = 'right';
    ctx.fillText('Tap or drag a card to play · 1–5 keys · R restart · M mute', 1256, 700);
  }

  function drawHands(state, anim, hoverIndex, selectedIndex, time, drag) {
    // Opponent's hand: charred backs, gently bobbing.
    const aiZones = aiHandLayout(state.aiHand.length);
    state.aiHand.forEach((card, i) => {
      const z = aiZones[i];
      const p = anim.pos(`ai-${card.id}`);
      if (p) drawCardBack(p.x, p.y, AI_CARD.width, AI_CARD.height, 0);
      else drawCardBack(z.x, z.y + Math.sin(time * 1.4 + i) * 2, AI_CARD.width, AI_CARD.height, 0);
    });
    // While a card is being dragged, the player's table slot lights up as
    // the drop target — brighter once the card is actually over it.
    if (drag) {
      const s = TABLE_SLOTS.player;
      const hot = isOverPlayerSlot(drag.x, drag.y);
      const pulse = 0.55 + 0.25 * Math.sin(time * 6);
      ctx.save();
      ctx.setLineDash([10, 8]);
      ctx.lineWidth = hot ? 4 : 2.5;
      ctx.strokeStyle = hot ? `rgba(242,201,76,${0.95})` : `rgba(242,201,76,${pulse})`;
      ctx.shadowColor = '#f2c94c';
      ctx.shadowBlur = hot ? 22 : 8;
      roundRect(ctx, s.x - 12, s.y - 12, CARD.width + 24, CARD.height + 24, 16);
      ctx.fillStyle = hot ? 'rgba(242,201,76,0.16)' : 'rgba(242,201,76,0.05)';
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = hot ? 'rgba(242,201,76,0.95)' : `rgba(244,241,230,${0.75})`;
      ctx.font = 'bold 15px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText(hot ? 'DROP TO PLAY' : 'DRAG HERE TO PLAY', s.x + CARD.width / 2, s.y + CARD.height + 30);
    }
    // Player's hand: face-up, hover lifts + tilts, selected card rises higher.
    // The dragged card is skipped here and drawn last, at the pointer.
    const zones = playerHandLayout(state.playerHand.length);
    state.playerHand.forEach((card, i) => {
      if (drag && drag.index === i) return;
      const z = zones[i];
      let lift = 0;
      let tilt = 0;
      if (i === selectedIndex) lift = 30;
      else if (i === hoverIndex) {
        lift = 18;
        tilt = (i - (zones.length - 1) / 2) * 0.02;
      }
      const p = anim.pos(`pl-${card.id}`);
      if (p) {
        drawCard(p.x, p.y, card, { glow: i === selectedIndex ? PALETTE.playerGlow : null });
      } else if (tilt !== 0) {
        ctx.save();
        ctx.translate(z.x + CARD.width / 2, z.y - lift + CARD.height / 2);
        ctx.rotate(tilt);
        ctx.translate(-CARD.width / 2, -CARD.height / 2);
        drawCard(0, 0, card, { glow: PALETTE.playerGlow });
        ctx.restore();
      } else {
        drawCard(z.x, z.y - lift, card, { glow: i === selectedIndex ? PALETTE.playerGlow : null });
      }
    });
    if (drag && drag.index < state.playerHand.length) {
      // The card under the finger: lifted, slightly bigger, glowing, on top.
      const card = state.playerHand[drag.index];
      ctx.save();
      ctx.translate(drag.x, drag.y);
      ctx.scale(1.06, 1.06);
      ctx.translate(-CARD.width / 2, -CARD.height / 2);
      drawCard(0, 0, card, { glow: PALETTE.playerGlow });
      ctx.restore();
    }
    return zones;
  }

  function drawTableCards(state, anim, time) {
    // v5: under a fate, each played card is drawn by its element's fate —
    // the loser is defeated in its own element's way, the winner celebrates
    // in its. Ties still burn the old generic way (anim.burn).
    const fate = anim ? anim.fate : null;
    if (state.playerPlayed) {
      const s = TABLE_SLOTS.player;
      const p = anim.pos('played-player');
      const x = p ? p.x : s.x;
      const y = p ? p.y : s.y;
      const kindle = !!(anim && anim.mendGlow && anim.mendGlow.side === 'player');
      if (fate) {
        drawFatedCard(x, y, state.playerPlayed, 'player', fate, time, { glow: PALETTE.playerGlow, kindle });
      } else {
        const burn = anim ? anim.burnProgress('player') : 0;
        drawBurningCard(x, y, state.playerPlayed, burn, time, { glow: PALETTE.playerGlow, kindle });
      }
      if (state.phase === 'reveal') {
        drawSmokeCurl(x + 24, y + 6, 34, time, 1);
        drawSmokeCurl(x + 84, y + 2, 28, time, 5);
      }
    }
    if (state.aiPlayed) {
      const s = TABLE_SLOTS.ai;
      const p = anim.pos('played-ai');
      const x = p ? p.x : s.x;
      const y = p ? p.y : s.y;
      const kindle = !!(anim && anim.mendGlow && anim.mendGlow.side === 'ai');
      if (state.aiRevealed) {
        // Flip: back shrinks to an edge, then the face grows out of it.
        let flip = Math.PI;
        if (state.phase === 'reveal') {
          flip = Math.min(1, Math.max(0, (state.phaseTime - 0.55) / 0.35)) * Math.PI;
        }
        if (flip < Math.PI / 2) drawCardBack(x, y, CARD.width, CARD.height, flip);
        else if (fate) drawFatedCard(x, y, state.aiPlayed, 'ai', fate, time, { glow: PALETTE.aiGlow, flip, kindle });
        else {
          const burn = anim ? anim.burnProgress('ai') : 0;
          drawBurningCard(x, y, state.aiPlayed, burn, time, { glow: PALETTE.aiGlow, flip, kindle });
        }
        if (state.phase === 'reveal' && flip >= Math.PI / 2) {
          drawSmokeCurl(x + 24, y + 6, 34, time, 9);
          drawSmokeCurl(x + 84, y + 2, 28, time, 13);
        }
      } else {
        drawCardBack(x, y, CARD.width, CARD.height, 0);
      }
    }
    // The campfire between the two cards, burning through the whole duel.
    drawCampfire(640, 345, time, anim);
    // v5: a Tide winner's wave washes across the table last, over the cards.
    if (fate && fate.winnerEl === 'tide') drawWave(fate, time);
  }

  function drawFloats(anim) {
    if (!anim) return;
    ctx.textAlign = 'center';
    for (const f of anim.floats) {
      const pop = 1 + 0.6 * Math.max(0, 1 - f.t * 3.5);
      const size = 30 * (f.scale || 1) * pop;
      ctx.globalAlpha = 1 - f.t;
      ctx.shadowColor = 'rgba(0,0,0,0.5)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 3;
      ctx.fillStyle = f.colour;
      ctx.font = `bold ${Math.round(size)}px ${FONT}`;
      // Dark outline so the number reads over cards and the fire alike.
      ctx.strokeStyle = 'rgba(10,10,8,0.85)';
      ctx.lineWidth = 5;
      ctx.strokeText(f.text, f.x, f.y - f.t * 70);
      ctx.fillText(f.text, f.x, f.y - f.t * 70);
    }
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.globalAlpha = 1;
  }

  function drawTitle(state, best, time, anim) {
    ctx.fillStyle = 'rgba(10,20,12,0.45)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // One paper card burning in a loop — the whole game in one image:
    // paper, fire, ash, then a fresh card.
    const fake = { id: 99, element: 'ember', value: 7, surge: false, mend: false, name: 'Ember 7' };
    const loop = time % 4;
    const bx = 640 - CARD.width / 2;
    const by = 372;
    if (loop < 2.8) {
      drawBurningCard(bx, by, fake, loop / 2.8, time, {});
      drawSmokeCurl(bx + 24, by + 6, 40, time, 2);
      drawSmokeCurl(bx + 84, by + 2, 34, time, 6);
    } else if (loop < 3.4) {
      ctx.fillStyle = 'rgba(60,60,64,0.4)';
      ctx.beginPath();
      ctx.ellipse(640, by + CARD.height - 12, 46, 11, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.globalAlpha = (loop - 3.4) / 0.6;
      drawCard(bx, by, fake, {});
      ctx.globalAlpha = 1;
    }
    drawWardenMedallion(640, 148, 42, time, anim);
    // Title letters, bobbing, each one glowing like an ember.
    const word = 'EMBER DUEL';
    ctx.font = 'bold 92px ' + FONT;
    const widths = [...word].map((ch) => ctx.measureText(ch).width);
    const total = widths.reduce((a, b) => a + b, 0);
    let x = 640 - total / 2;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    [...word].forEach((ch, i) => {
      const bob = Math.sin(time * 2 + i * 0.6) * 4;
      ctx.globalAlpha = 0.72 + 0.28 * (0.5 + 0.5 * Math.sin(time * 2.4 - i * 0.7));
      ctx.shadowColor = '#ff8c42';
      ctx.shadowBlur = 16;
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.shadowBlur = 0;
      ctx.fillText(ch, x + 3, 253 + bob);
      ctx.shadowColor = '#ff8c42';
      ctx.shadowBlur = 16;
      ctx.fillStyle = PALETTE.gold;
      ctx.fillText(ch, x, 250 + bob);
      ctx.shadowBlur = 0;
      x += widths[i];
    });
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = '28px ' + FONT;
    ctx.fillText('A card duel against the Ash Warden', 640, 300);
    ctx.font = '17px ' + FONT;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Every card burns. The loser turns to ash.', 640, 340);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 24px ' + FONT;
    ctx.globalAlpha = 0.6 + 0.4 * Math.sin(time * 3);
    ctx.fillText('Tap a card or drag it to the table · tap to start', 640, 600);
    ctx.globalAlpha = 1;
    if (best > 0) {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = 'bold 18px ' + FONT;
      ctx.fillText(`Best duel: ${best} tricks won`, 640, 640);
    }
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '15px ' + FONT;
    ctx.fillText('An original game · no cards, art or names borrowed from any other game', 640, 690);
  }

  function drawOver(state, best, time, anim) {
    ctx.fillStyle = state.playerWon ? 'rgba(8,12,10,0.6)' : 'rgba(8,12,10,0.78)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    if (state.playerWon) {
      // The campfire becomes a bonfire: one big flame, embers rising.
      drawFlame(640, 640, 110, 84, time, 11);
      drawFlame(640, 640, 70, 52, time, 23);
      ctx.fillStyle = '#6b6f78';
      for (let i = 0; i < 7; i += 1) {
        const a = (i / 7) * Math.PI * 2 + 0.3;
        ctx.beginPath();
        ctx.ellipse(640 + Math.cos(a) * 62, 640 + Math.sin(a) * 14, 13, 8, a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.save();
      ctx.shadowColor = '#ff8c42';
      ctx.shadowBlur = 24;
      ctx.fillStyle = PALETTE.gold;
      ctx.font = 'bold 84px ' + FONT;
      ctx.fillText('VICTORY', 640, 300);
      ctx.restore();
      ctx.fillStyle = PALETTE.text;
      ctx.font = '26px ' + FONT;
      ctx.fillText('The Warden\'s last ember goes out. The table is yours.', 640, 345);
    } else {
      // Your cards are a pile of ash now.
      ctx.fillStyle = 'rgba(120,122,128,0.5)';
      ctx.beginPath();
      ctx.ellipse(640, 630, 120, 26, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(640, 618, 70, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e5534b';
      ctx.font = 'bold 84px ' + FONT;
      ctx.fillText('DEFEAT', 640, 300);
      ctx.fillStyle = PALETTE.text;
      ctx.font = '26px ' + FONT;
      ctx.fillText('Your embers scatter across the table.', 640, 345);
    }
    // Score panel.
    roundRect(ctx, 420, 368, 440, 92, 16);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(242,201,76,0.5)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.font = '20px ' + FONT;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`Rounds played: ${state.round} · Tricks won ${state.tricksWon} – lost ${state.tricksLost} · Ties ${state.ties}`, 640, 402);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 22px ' + FONT;
    ctx.globalAlpha = 0.6 + 0.4 * Math.sin(time * 3);
    ctx.fillText('Press R or click to duel again', 640, 438);
    ctx.globalAlpha = 1;
    if (best > 0) {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = '18px ' + FONT;
      ctx.fillText(`Best duel: ${best} tricks won`, 640, 500);
    }
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(8,12,10,0.7)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    roundRect(ctx, 440, 280, 400, 140, 16);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(242,201,76,0.5)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 56px ' + FONT;
    ctx.fillText('PAUSED', 640, 340);
    ctx.font = '20px ' + FONT;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Press P or Esc to return to the table', 640, 390);
  }

  function draw(state, screen, ui, time) {
    ctx.save();
    drawTable(time, ui.anim, screen);
    if (screen === SCREEN_TITLE) {
      drawTitle(state, ui.best, time, ui.anim);
      drawParticles(ui.anim, 'front');
      ctx.restore();
      return [];
    }
    // Top bar: names above the life bars, numbers clear of the edges.
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 17px ' + FONT;
    ctx.fillText('ASH WARDEN', 24, 22);
    lifeBar(24, 30, 260, state.aiLife, 'left', ui.anim);
    ctx.textAlign = 'right';
    ctx.fillText('YOU', 1256, 22);
    lifeBar(996, 30, 260, state.playerLife, 'right', ui.anim);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.muted;
    ctx.font = 'bold 16px ' + FONT;
    ctx.fillText(`ROUND ${state.round} · TRICKS ${state.tricksWon}–${state.tricksLost}`, 640, 36);
    drawWardenMedallion(640, 66, 22, time, ui.anim);

    // On the over screen the table clears: no hands, no played cards — the
    // bonfire / ash mound and the verdict own the frame instead.
    let zones = [];
    if (screen !== SCREEN_OVER) {
      zones = drawHands(state, ui.anim, ui.hoverIndex, ui.selectedIndex, time, ui.drag);
      drawTableCards(state, ui.anim, time);
      messageLine(state.message);
      legend();
    }
    drawFloats(ui.anim);
    drawFlights(ui.anim);
    drawParticles(ui.anim, 'front');

    if (screen === SCREEN_OVER) drawOver(state, ui.best, time, ui.anim);
    else if (screen === SCREEN_PAUSED) drawPaused();
    ctx.restore();
    return zones;
  }

  return { draw, drawCard, drawCardBack, fit };
}
