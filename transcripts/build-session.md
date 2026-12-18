# Build session transcript — Ember Duel (best-card-game-20261218-0000)

## Session
- Builder session (subagent): `072b3db3-ddba-455a-b342-08b6e9955434`
- Parent session: `e545bf56-b5a4-49c8-b641-a7a0b7c1f767`
- Started: 18 Dec 2026 ~16:38 WIB (09:38 UTC) — **after** the competition
  opened (18 Dec 2026 00:00 UTC), so the session satisfies the kit's
  thinking_in_window transcript gate.
- Task: unfiltered work hunt; build (do not file) the best buildable
  TaskMarket/MakeFun item. The card-game round was selected from a live
  scan of all 1,272 MakeFun competitions (54 free with future deadlines).

## What happened in this session, in order
1. TaskMarket scan via direct curl (300 newest tasks, 6 pages): 6 nongated
   open tasks, all already known/blocked; 290 gated tasks still carry
   `tap:identity:verified` (TAP not recovered).
2. MakeFun scan via `scan.mjs` (13 pages, 1,272 competitions): 153 with
   future deadlines, 54 free. Best-card-game ($100, top 50, free, 15,181
   subs, deadline 19 Dec 07:00 WIB) selected as the only free round with a
   real pool and a build feasible in the time left.
3. Kit downloaded from `https://make.fun/c/best-card-game-20261218-0000/kit`
   (kit.tar.gz, bundle sha256 `cac5e340…`), extracted to
   `~/workspace/makefun/kits/best-card-game-20261218-0000/`.
4. Game designed and written from scratch in this session (11 modules under
   `game/src/`): config, deck, ai, world, anim, render, sound, input,
   shots, main, random (kit's seeded RNG reused). Original rules: 40-card
   deck, 4-element advantage cycle +4, Mend heal 3, Surge value 10.
5. Headless rules test written (`/tmp/ember-duel-test.mjs`) and run: 500
   duels simulated against the shipped modules. First run caught the win
   screenshot staging losing (a stacked shuffle); fixed by giving the shot
   autopilot a win-probability pilot plus a deterministic retry loop.
   Re-ran: ALL RULE TESTS PASSED.
6. Screenshots: the VM's Chromium refuses localhost navigation
   (ERR_BLOCKED_BY_LOCAL_NETWORK_ACCESS_CHECKS) and its `--screenshot` CLI
   writes no file, so scenes were shot via puppeteer-core + CDP against a
   file:// bundle of the identical modules (bundler at
   `/tmp/ember-shot/bundle.mjs`, shots at `/tmp/ember-shot/shoot.mjs`).
   All 4 scenes rendered with zero console errors.
7. Visual inspection of all 4 screenshots found and fixed two render bugs:
   top-bar label/number overlap, and the element band's rounded-rect path
   never being filled (missing `ctx.fill()` — label sat on ivory).
   Re-shot after each fix; final shots verified by eye.
8. Interactive browser play-test (`/tmp/ember-shot/interactive.mjs`):
   Enter starts, keys play cards, 4 tricks live, zero errors.
9. Dossier build: `MAKEFUN_OUTPUT_DIR=/tmp/ember-out node main.ts` —
   exit 0, `dossier.json` 302 KB. Entry totals 352 KB.
10. No submission was filed in this session. No money spent (entry is free).

## Files produced
- Entry: `~/workspace/makefun/entries/best-card-game-ember-duel/`
  (game/, screenshots/, main.ts, vendor/, shots.json, serve.ts, README.md,
  LICENSE, BUILD-LOG.md, this file)
- Test scripts (not part of the entry): `/tmp/ember-duel-test.mjs`,
  `/tmp/ember-shot/bundle.mjs`, `/tmp/ember-shot/shoot.mjs`,
  `/tmp/ember-shot/interactive.mjs`
