# Scripts

Run with `bun run <name>` where `package.json` has one, else `bun scripts/<file>.ts`. Heavy things go behind `bun run guard --` (`guard.ts`, `guard/`; numbers in `guard/guard.constants.ts`): probes, tests, headless runs, builds and browser scripts, one copy each, and a probe sets an end to its own loops; a long one takes `--time`. `dev`, a Vite server, `check`, `typecheck`, `board`, `find`, `verify` and `land` run as they are. Browser scripts need your own Vite (port 52xx, never 5173 or 5174) and the one-Chrome lock: `mkdir -p out && mkdir out/browser.lock`, free with `rmdir` on every exit path, turns of about 2 minutes. If it is older than 90 s and `pgrep -f 'MacOS/Google Chrome .*--headless'` finds nothing twice, 15 s apart, you may remove it. `CHROME_PATH` picks the browser.

- `find` (`find.ts`, `find/`): search with this first, `bun run find -- "<plain question>"`, also `--who` and `--map`; half of plain-word questions find the file in the first five, else use grep (`--measure` counts it on 40 known ones, by hand). Words it should treat alike go in `find/find.constants.ts`; its index builds itself in `out/find/`.
- `tune`: headless multi-seed universe runs, env vars such as `SEEDS=1..3`, `DURATION=600`, `DISABLE=feat1,feat2` (parsed in `tune/env.ts`).
- `profile`: a profile run. `bench`, `sample`.
- `gravity-bench`: in bun; `--chrome` runs it in the browser.
- The browser modes of `profile` and `gravity-bench` load `localhost:5173`, the owner's server, which the script fixes: do not run them without the owner's word.
- `bun scripts/shots.ts <plan.json> [--before <commit or folder>] --out <dir>`: in-game screenshots, zoom sweeps and gifs from a plan, before beside after on one sheet; use it for every visual change (skill `shots`). Runs its own Vite on a frozen copy and takes the browser lock itself (`SHOTS_LOCK`, default `out/browser.lock`).
- `shoot`: Playwright screenshots; set `CHROME_PATH`.
- `bun scripts/galaxyRecords.ts`: the sim's galaxy records at marks (`SEEDS`, `DURATION`, `EVERY`, `THREADS`).
- `bun scripts/speedLock.ts`: speed comparison across source trees. How to run and read it: the `speed-gate` skill.
- `trace` (`--url http://127.0.0.1:<port> --out <file.json>`, `--years <yr/s>` after the first leg's 120 game-s): a behaviour trace for refactors in headless Chrome, categorical facts with digits masked. A pure move must give byte-identical JSON. Record the base tree twice first to see it is stable, then yours. It proves little for new UI: its universe has no home world with countries.
- `alloc-probe` (`alloc/`): bytes made per frame and the places that make them, in four scenes; needs `--url`, `--saves`, `--out`, `--lock`, and `--sites` for the list.
- `guide-shots` (`guideShots.ts`): the `[?]` guide pictures, from `SAVE=<file.lifeborn>` or `SEED` run until `CIVS` civilisations live; writes 1x and 2x crops and `manifest.json` into `public/guide`. `ONLY=<ids>`, `GUIDE_LOCK=<dir>` (use `out/browser.lock`), `--url` or its own Vite on 5291.
- `bun scripts/artProbe.ts --url http://127.0.0.1:<port>` (`SAVE`, `DPRS`, `VIEWS`, `SCALES`, `ONLY`, `OUT`, `WHY=1`): lists every `.art` element and canvas in `#ui` that is not on whole device pixels, across windows, sizes and UI scales; exits 1 while anything is listed. Re-run after changing a window's layout.
- `bun scripts/wheelDriftProbe.ts --url http://127.0.0.1:<port>` (`--only`, `--clocks`): how far the wheel's target moves on screen per notch. Run on base and on your tree after touching wheel, follow or close-up.
- `vite.fonts.mjs`: the Vite config for agents and tree copies (`VROOT`, `VCACHE`, `VPORT`). A copy whose `node_modules` is a symlink needs it, or the pixel font is refused and every screenshot is wrong.

Haiku capture agents stall on long waits: bound each step with a timeout.

## Verify and land

- `bun run land -- --quick -F <message file> <files...>`: check, the tests those files can move at run time (type-only imports do not count), the build. A sim change also runs the long goldens and `tests/resume-exact.test.ts`, and may select nearly the whole suite.
- A quick commit, and one that was rebased over another landing, goes on a list inside the git folder as owing a full run. `bun run verify -- --head` runs it over HEAD in a clean copy while the tree is worked on: green empties the list, red names the failing tests and the listed commits that can have done it.
- A landing that finds HEAD moved by commits sharing no file verifies what both can move and commits; a shared file refuses.
- As many test processes run at once as cores allow (4 while the owner is at the computer, up to the free fast cores after 10 idle minutes) and the booked memory holds. bun gives little back between files, so a process gets files only up to a weight (`verify/limits.ts`; weights in `verify/memory.json`, written by `--record`). A test helper keeps only what is in use: one that lists every page or worker it made holds all their worlds to the end of the process. The run names the files of a process that held more than planned, and the files with no record. The long goldens run beside the tests, the timing tests after them, one at a time. A run beside another takes what it left of the processes. A shard's test has 120 s; a timing file keeps bun's 5 s, stretched with the load.

## Code rules

`bun scripts/checks/rules.ts`, part of `bun run check`. The numbers and where each rule applies: `scripts/checks/rules/limits.constants.ts`. Folders: 12 files (`src`, `scripts`, `tests`, styles too). Functions: 80 lines, 7 parameters, nesting 4, complexity 25. Files: 25 functions, one class (small error classes may share), 20 exports (constants files may hold more). No `any`, `as unknown as`, bare `@ts-expect-error`, default export or console call in `src`, exported `let`, empty catch without a note, clock or `Math.random` in sim folders, new module-level `let`. Tests are exempt from all but the folder rule.

What is over a limit today stands in `scripts/checks/rules.list.txt`, a line each (rule, path, function, number, print of the code). The new and the larger fail. A number above the code, or a line no longer needed, is a `warning:` that check prints. While `FOLDERS_MAY_GROW` is on, so is a listed folder that grew; a new folder over the limit fails. Do not edit the list by hand:

- `bun scripts/checks/rules.ts --write-limits`: lowers numbers, drops done lines, follows moves. All or nothing: while anything new or larger is there it writes nothing, except a counted practice that only changed files.
- `--accept-new` with it also writes new and larger ones: a deliberate choice, for the integrator, to be seen in the diff.
- A move: a file or function whose old path is gone and whose code is the same (imports aside) takes its number along. Else add `--moved <file>`: `old new` a line (a tab between paths with spaces), files or folders, or the output of `git diff HEAD --name-status -M` with the moves staged or made with `git mv`. A folder's own number moves only by an `old new` line for the folder. Paths in `CLOCK_ALLOWED` are changed by hand.
- A commit's list is written from the committed files: `land` calls `withTightList` (`checks/rules.ts`) before its commit, so the list goes in even unnamed, and the tree's own follows unless it was changed meanwhile. Name the list among the files when your change needs a new line in it.
- `land` refuses a commit whose list has a line that is new or larger than HEAD's (`listGrowth`), unless given `--accept-new`: the integrator's choice, never the builder's.
