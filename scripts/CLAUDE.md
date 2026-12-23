# Scripts

Run with `bun run <name>` where `package.json` has one, else `bun scripts/<file>.ts`. Browser scripts need your own Vite (port 52xx, never 5173 or 5174) and the one-Chrome lock: `mkdir -p out && mkdir out/browser.lock`, free with `rmdir` on every exit path, turns of about 2 minutes. If it is older than 90 s and `pgrep -f 'MacOS/Google Chrome .*--headless'` finds nothing twice, 15 s apart, you may remove it. `CHROME_PATH` picks the browser.

- `tune`: headless multi-seed universe runs, env vars such as `SEEDS=1..3`, `DURATION=600`, `DISABLE=feat1,feat2` (parsed in `tune/env.ts`).
- `profile`: a profile run. `bench`, `sample`.
- `gravity-bench`: in bun; `--chrome` runs it in the browser.
- The browser modes of `profile` and `gravity-bench` load `localhost:5173`, the owner's server, which the script fixes: do not run them without the owner's word.
- `bun scripts/shots.ts <plan.json> [--before <commit or folder>] --out <dir>`: in-game screenshots, zoom sweeps and gifs from a plan, before beside after on one sheet; use it for every visual change (skill `shots`). Runs its own Vite on a frozen copy and takes the browser lock itself (`SHOTS_LOCK`, default `out/browser.lock`).
- `shoot`: Playwright screenshots; set `CHROME_PATH`.
- `bun scripts/galaxyRecords.ts`: the sim's galaxy records at marks (`SEEDS`, `DURATION`, `EVERY`, `THREADS`).
- `bun scripts/speedLock.ts`: speed comparison across source trees. How to run and read it: the `speed-gate` skill.
- `trace` (`--url http://127.0.0.1:<port> --out <file.json>`, `--years <yr/s>` after the first leg's 120 game-s): a behaviour trace for refactors in headless Chrome, categorical facts with digits masked. A pure move must give byte-identical JSON. Record the base tree twice first to see it is stable, then yours. It proves little for new UI: its universe has no home world with countries.
- `guide-shots` (`guideShots.ts`): the `[?]` guide pictures, from `SAVE=<file.lifeborn>` or `SEED` run until `CIVS` civilisations live; writes 1x and 2x crops and `manifest.json` into `public/guide`. `ONLY=<ids>`, `GUIDE_LOCK=<dir>` (use `out/browser.lock`), `--url` or its own Vite on 5291.
- `bun scripts/artProbe.ts --url http://127.0.0.1:<port>` (`SAVE`, `DPRS`, `VIEWS`, `SCALES`, `ONLY`, `OUT`, `WHY=1`): lists every `.art` element and canvas in `#ui` that is not on whole device pixels, across windows, sizes and UI scales; exits 1 while anything is listed. Re-run after changing a window's layout.
- `bun scripts/wheelDriftProbe.ts --url http://127.0.0.1:<port>` (`--only`, `--clocks`): how far the wheel's target moves on screen per notch. Run on base and on your tree after touching wheel, follow or close-up.
- `vite.fonts.mjs`: the Vite config for agents and tree copies (`VROOT`, `VCACHE`, `VPORT`). A copy whose `node_modules` is a symlink needs it, or the pixel font is refused and every screenshot is wrong.

Haiku capture agents stall on long waits: bound each step with a timeout.
