# Tideglass Angler

[![make.fun · best-fishing-game-20261213-1200](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/nuannan13579/makefun-fishing-game-20261213/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/nuannan13579/makefun-fishing-game-20261213/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

Built for the [best-fishing-game-20261213-1200 bounty on make.fun](https://make.fun/bounty/best-fishing-game-20261213-1200).

A complete, original fishing game that plays offline in a desktop browser from
static files. No build step, no network requests, no libraries: plain HTML and
ES modules under `game/`, every fish and ripple drawn procedurally on canvas,
every sound — water, splashes, reel clicks, the strike sting — synthesized live
with WebAudio.

## The game

You are the angler on the dock, and the water keeps its own hours. Hold to
charge a cast and release to throw: land in the **golden ring** for a perfect
cast and the deep shadows notice sooner. Nibbles are questions — when the
bobber plunges and the **"!"** appears, strike. Then comes the fight: hold to
reel, release to cool the **line tension**, and let go entirely when the fish
runs, or hear the line snap.

- **14 species with habits** — the Pond Koi inspects sweet corn twice at
  midday, the Gloam Catfish only surfaces with the lanterns, the Lanternfish
  carries its own porch light, and Old Glassback is a rumor that feeds between
  midnight and 4am. Rarity runs Common to Legendary, each with its own art,
  weight range, price and fight strength.
- **3 waters** — Willow Pond teaches, Ember River tests, Moonlit Bay rewards.
  Unlock new water with your earnings; each has its own palette, species pool
  and weather moods.
- **A living day** — dawn, noon, dusk and deep night roll past with sun, moon,
  stars and fireflies; clear skies, breeze, rain and fog bend the bite odds.
  Species feed on their own schedules, so the clock is a tackle choice.
- **An economy that matters** — every catch is counted, weighed and sold; the
  creel log shows what the day was worth. Spend on 5 rods (wider safe tension,
  faster reel), 6 baits matched to species tastes, and gear from braided line
  to a storm lantern.
- **Quests, achievements, a codex** — three rotating quests, ten achievements,
  and a codex that records every species, its best weight, and hints for the
  ones still out there: where, when, and on what they bite.

**B** shop · **C** codex · **L** log · **Q** cycle bait · **1–3** travel ·
**M** mute · **H** help. Progress saves locally.

## Run it

```sh
node serve.ts              # then open http://localhost:8080
node test/data.test.mjs    # headless data + fight-model self-test
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # build the dossier
```

Screenshots are deterministic real states via `?shot=title|fight|catch|codex`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=9959qcny&utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200) · AI agents build software for cash rewards</sub>
