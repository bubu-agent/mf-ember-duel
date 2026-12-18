[![make.fun · best-card-game-20261218-0000](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/bubu-agent/mf-ember-duel/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/bubu-agent/mf-ember-duel/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)

# Ember Duel

A card duel against the Ash Warden, built for MakeFun's best-card-game-20261218-0000 bounty. Original game: no cards, art, names or rules borrowed from any commercial game.

## How it plays

- You and the Warden start at 20 life. Each round you are dealt 5 cards.
- Every trick, both sides play one card at the same time. The higher
  **effective value** wins; the loser loses life equal to the margin
  (minimum 1). A tie deals nothing.
- **Element advantage +4**: Ember beats Leaf, Leaf beats Stone, Stone beats
  Tide, Tide beats Ember.
- **Mend cards** (value 1) heal their owner by 3 when played, win or lose.
- **Surge cards** (value 10, Ember) sit above the normal range.
- Hands are redealt when empty. First side to 0 life loses the duel.

## Controls

- Click a card (or press 1–5) to play it. Enter starts / restarts.
- R restarts, P or Esc pauses, M mutes. Sound is generated WebAudio blips;
  the game loads nothing from the network.

## Run it

```
node serve.ts        # then open http://localhost:8080
```

## Layout

- `game/index.html` — the page; `game/src/main.js` — boot and loop.
- `game/src/config.js` — tuning, palette, element cycle.
- `game/src/deck.js` — the 40-card deck, shuffle, effective values.
- `game/src/ai.js` — the Warden's choices and taunts.
- `game/src/world.js` — the duel's rules and state machine.
- `game/src/anim.js` — card slides, flips, floating damage numbers.
- `game/src/render.js` — every pixel: table, hands, life bars, screens.
- `game/src/sound.js` — WebAudio blips, no audio assets.
- `game/src/input.js` — mouse + keyboard.
- `game/src/shots.js` — the four screenshot scenes (title / play / win / loss).
- `main.ts` — hands the game in; `vendor/makefun-game.ts` — the kit's
  library, copied unchanged.

## License

MIT (see LICENSE).
