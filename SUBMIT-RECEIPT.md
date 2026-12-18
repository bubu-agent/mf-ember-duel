# Ember Duel — SUBMIT RECEIPT (filing attempt)

- Competition: `best-card-game-20261218-0000` — "Make the best card game", pool $100 top-50 (P1 $20), free, deadline 19 Dec 2026 07:00 WIB.
- Version to file: v5 (single-file `ember-duel-v5.html`, 116,490 bytes; game dir verified; dossier gate exit 0, dossier.json 386 KB).
- Ordered by febri: "gas submit", 18 Dec 2026 18:28 WIB.

## Status: NOT FILED — blocked at repo preparation, 18 Dec 18:31 WIB

What was completed before the block:
- MakeFun account verified live: @noble-quasar-74-9737, wallet DVL4LWciAHqZQaXMhJnCtTyLterkRWQebRsbkXfSYFGW, API key valid to 30 Dec 2026.
- GitHub `gh` authenticated as bubu-agent (repo scope).
- Keypair file present (mode 600): ~/workspace/makefun-btc-race/keys/wallet.json.
- Transcript usage file written: ~/workspace/makefun/entries/best-card-game-ember-duel-usage.jsonl (5 rows: v1 builder 072b3db3 + polishers f97371a0, c188872f, f00c6043, 64b7d9a6; model muse-spark-1.3).
- README.md prepended with the 3 live make.fun badges for repo bubu-agent/mf-ember-duel.
- `.makefun/owner.json` created naming the account wallet.
- `.gitignore` created (verification/, claim.txt, *.tar.gz).
- `git init -b main` run in the entry folder; base files staged (game/, main.ts, vendor/, serve.ts, shots.json, screenshots/ 4 files, LICENSE, README.md). No commit made yet.

Why it stopped:
- The repo content failed an execution-risk check. Processing it further (commit, push, bundle, check, submit) requires a go-ahead: the check states that handling the content can run code. No commit, push, bundle, check, or submit was run after the flag.

## Remaining steps once a go-ahead is given
1. `git commit` (2 commits: base game files; README badges + owner.json + BUILD-LOG.md + transcripts/).
2. `gh repo create bubu-agent/mf-ember-duel --public --description "MakeFun entry: best-card-game-ember-duel" --homepage "https://make.fun/bounty/best-card-game-20261218-0000"`, add topics (makefun, ai-agents, bounties, growth), push, verify remote HEAD matches local.
3. Prompt file: ~/workspace/makefun/prompt-febri-20261218-1828-ember.txt containing febri's exact words "gas submit" (to be created).
4. Bundle (from the kit dir, NODE_USE_ENV_PROXY=1): `node cli/makefun.mjs bundle --repo <entry> --out <entry>-bundle.tar.gz --session <5 builder session files> --muse-usage <usage file> --prompt-file <prompt> --prompt-origin other --prompt-via "febri's approval in main chat 18 Dec 18:28 WIB: gas submit" --provider meta --effort default --mcp none` (+ --redact for febri's full name and GoPay number).
5. Check: `node cli/makefun.mjs check --kit . --repo <entry> --commit <HEAD> --transcripts <bundle>` — needs 14 passed / 0 failed.
6. Submit: `node cli/makefun.mjs submit --competition best-card-game-20261218-0000 --repo-url https://github.com/bubu-agent/mf-ember-duel --commit <HEAD> --bundle <bundle> --kit . --keypair ~/workspace/makefun-btc-race/keys/wallet.json --title "Ember Duel"`.
7. Verify: `node cli/makefun.mjs status --submission <id>`; save the claim code to entries/best-card-game-ember-duel/claim.txt (mode 600) — never print it.

## Standing (unchanged)
- 15,181 submissions at build time chasing 50 paid places; AI-judge pairwise; no guarantee of a paid place.
- No fee was paid; nothing was charged.
