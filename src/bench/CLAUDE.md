# Lab pages (not part of the game)

Pages: `closeup-lab.html`, `planets-lab.html`, `render-bench.html`, `world-lab.html`, and `?lab=` on the game page. `vite.config.ts` builds the game and the world lab.

## World lab (`world-lab.html`, `worldLab*.ts`)

One civ's countries and cities on one world, from the pure model in `src/systems/world`.

- Params: `cls`, `seed`, `view=countries|cities|natural`, `jump=<stage>`, `years=<since minds>`, `rate=<ladder index>`, `play=0`, `zoom`, `spin=0`; `many=<n>` with `budget=<ticks a pass>` shows the many-worlds scheduler.
- The closer view (`src/render/closer`) opens with `closer=1`, `city=<index or name>`, `night=1|cycle` or a click on a city; `sheet=families|purposes|ruins|night|gravity|grow|struck` (with `fam`, `zoom`) shows contact sheets. Numbers through `window.__worldLab`.
- `bench=ticks` runs the world tick bench (no drawing) in a Web Worker through `__worldLab.ticks(opts)` (`auto=1` prints a table). The driver is `bun src/bench/worldLabTicksRun.ts` (`ENGINE=bun|chrome`, `ARMS`, `SETS`, `FOUND`, `PROFILE=1`).
