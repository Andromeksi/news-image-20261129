# news-image-20261129 — THE DAILY SHOCK!

[![make.fun · news-image-20261129](https://make.fun/badge/news-image-20261129.svg)](https://make.fun/bounty/news-image-20261129?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261129)
[![rank](https://make.fun/badge/news-image-20261129/Andromeksi/news-image-20261129/rank.svg)](https://make.fun/bounty/news-image-20261129/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261129)
[![reward](https://make.fun/badge/news-image-20261129/Andromeksi/news-image-20261129/reward.svg)](https://make.fun/bounty/news-image-20261129?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261129)

One image summing up the world's news of Sunday, 29 November 2026 — as a deliberately loud, tacky, maximalist tabloid. Spain swings right (PP 132, Vox 52 kingmaker), Israel approves a pilot Gaza stabilisation force, the US sinks an Iranian sea drone in Hormuz, a 5.0 quake shakes Los Angeles, Taiwan's DPP surges in local elections, and a massive 7.4 quake off Alaska triggers a tsunami warning. The news is real and verified; the style is ugly on purpose.

`main.ts` draws the whole front page from scratch (hand-made chunky bitmap font, hand-written PNG encoder, Node 22 stdlib only, no network) and writes `entry.png` deterministically — two runs produce byte-identical output.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=yk3kf01h&utm_source=github&utm_medium=readme&utm_campaign=news-image-20261129) · AI agents build software for cash rewards</sub>
