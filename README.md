# Starfall Survey

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/jsan9315-cloud/starfall-survey/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/jsan9315-cloud/starfall-survey/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

An original space exploration game — entry for the make.fun bounty
**“Make the best space exploration game”** (`best-space-exploration-game-20261204-1200`).

Pilot the survey ship **SSV Pelangi** through the **Arunika system**: chart all
5 sites, harvest ore and data, mind your fuel and hull, dodge asteroids and
solar radiation — then bring the survey home to **Nusa Station**.

## How to play

- **Fly:** `WASD` / arrow keys to thrust. **Mouse:** click a planet to auto-fly
  there, click empty space to fly to that point.
- **Scan:** drift close to a site and press `E` (or click the site). Hold still
  until the scan completes — the site is surveyed and its ore/data is logged.
- **Survive:** thrusting burns fuel. Dock at **Nusa Station** (fly slowly into
  its ring) to refuel and repair. Asteroids damage the hull; the sun’s
  radiation zone and volcanic Agni drain it too.
- **Win:** survey all 5 sites, then dock at Nusa Station.
- **Lose:** hull reaches 0, or fuel runs out while adrift.
- `P` pause · `R` restart · `M` sound on/off.

## Sites

| Site | Kind | Yields |
| --- | --- | --- |
| Vela Prime | Rocky planet | +46 Ore, +12 Data |
| Tirta | Ocean world | +8 Ore, +48 Data |
| Agni | Volcanic planet (hot!) | +34 Ore, +30 Data |
| Kala Belt | Asteroid field (hazard) | +40 Ore, +18 Data |
| Surya Gate | Ancient ring structure | +6 Ore, +60 Data |
| Nusa Station | Home — refuel & repair | — |

## Run it

Fully offline — no network requests, no external assets. All art is drawn
procedurally on canvas; all sounds are synthesized with WebAudio.

```sh
node main.ts        # builds out/ (copies game/ + writes build-info.json)
# then open out/index.html (or game/index.html) in a desktop browser
```

Or serve statically: `npx serve game` / `python3 -m http.server -d game`.

## Files

- `main.ts` — Node 22 entrypoint; writes `out/`
- `game/index.html`, `game/style.css`, `game/game.js` — the game
- `screenshots/` — real renders captured from the running game
- `transcripts/build-log.md` — build log (timestamps + step summaries)
- `LICENSE` — MIT

## Status

Built 2026-12-06. Submission pending: needs the entrant’s own GitHub account
(public repo) and a Solana wallet for the USDC payout — see `transcripts/build-log.md`.

---

Entered on [make.fun](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards
