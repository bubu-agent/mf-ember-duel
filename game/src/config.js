// Every tuning number, colour and rule constant for Ember Duel, in one place.
// The table is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;

/** Life each duellist starts with. */
export const START_LIFE = 20;

/** Cards dealt to each hand at the start of a round. */
export const HAND_SIZE = 5;

/** Bonus a card gets when its element beats the other card's element. */
export const ADVANTAGE_BONUS = 4;

/** Life a Mend card (value 1) restores to its owner when played. */
export const MEND_HEAL = 3;

/** Minimum damage the trick winner deals, even on a 1-point margin. */
export const MIN_DAMAGE = 1;

/** How long the loser card's fate plays out on the table after a trick resolves (s). v5: 2.2 s so each element's win/loss animation has a staged beat (ignition → peak → settle). */
export const SHOW_DURATION = 2.2;

/** The four elements, in cycle order. Each beats the next one in the list. */
export const ELEMENTS = [
  { key: 'ember', name: 'Ember', glyph: '▲', colour: '#e5534b', dark: '#8f2b25', beats: 'leaf' },
  { key: 'leaf', name: 'Leaf', glyph: '◆', colour: '#58b368', dark: '#2c6b38', beats: 'stone' },
  { key: 'stone', name: 'Stone', glyph: '●', colour: '#9aa5b1', dark: '#5b6673', beats: 'tide' },
  { key: 'tide', name: 'Tide', glyph: '■', colour: '#4fc3f7', dark: '#236a8f', beats: 'ember' },
];

/** Card geometry on the table (logical pixels). */
export const CARD = { width: 110, height: 154, radius: 12, gap: 16 };

export const PALETTE = {
  felt: '#14532d',
  feltDark: '#0d3b1f',
  feltLight: '#1d6b3c',
  rail: '#0a2e18',
  gold: '#f2c94c',
  panel: '#101820',
  panelEdge: '#2a3644',
  text: '#f4f1e6',
  muted: '#a8b3a0',
  cardBack: '#7a1f2b',
  cardBackEdge: '#f2c94c',
  playerGlow: '#f2c94c',
  aiGlow: '#e5534b',
  char: '#0a0503',
  smoke: '#8a8f98',
  emberCore: '#ff8c42',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'ember-duel.best';
